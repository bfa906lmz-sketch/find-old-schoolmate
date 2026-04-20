'use strict';

let cloud;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (error) {
  cloud = null;
}

const FUNCTION_NAME = 'founderInvite';
const COLLECTIONS = {
  founderInvites: 'founderInvites',
  classGroups: 'classGroups',
  memberships: 'memberships',
  users: 'users',
  notifications: 'notifications',
  auditLogs: 'auditLogs',
};

function makeMeta(todo = []) {
  return {
    requestId: `${FUNCTION_NAME}-${Date.now()}`,
    source: 'cloud',
    todo,
  };
}

function ok(data, todo = []) {
  return {
    success: true,
    data,
    meta: makeMeta(todo),
  };
}

function fail(message, code = 'BAD_REQUEST', details = {}) {
  return {
    success: false,
    data: null,
    error: {
      code,
      message,
      details,
    },
    meta: makeMeta(),
  };
}

function nowIso() {
  return new Date().toISOString();
}

function getDb() {
  if (!cloud) {
    throw new Error('wx-server-sdk not available');
  }
  return cloud.database();
}

function getOpenId() {
  if (!cloud) {
    return '';
  }
  const context = cloud.getWXContext();
  return context.OPENID || '';
}

function uniqStrings(list) {
  return Array.from(new Set((Array.isArray(list) ? list : []).filter(Boolean).map((item) => String(item))));
}

function mapFounderInvite(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    classId: doc.classId,
    inviterId: doc.inviterId || '',
    inviteeName: doc.inviteeName || '',
    inviteeUserId: doc.inviteeUserId || '',
    inviteeLookupId: doc.inviteeLookupId || doc.inviteeUserId || '',
    inviteeNote: doc.inviteeNote || '',
    status: doc.status || 'pending',
    acceptedBy: doc.acceptedBy || '',
    createdAt: doc.createdAt || '',
  };
}

async function safeAdd(db, collectionName, data) {
  try {
    await db.collection(collectionName).add({ data });
  } catch (error) {
    console.warn(`${collectionName} add skipped`, error);
  }
}

async function handleList(event) {
  const db = getDb();
  const classId = String(event.classId || '').trim();
  if (!classId) {
    return ok([]);
  }
  const result = await db.collection(COLLECTIONS.founderInvites).where({ classId }).limit(100).get();
  const items = (result.data || [])
    .sort((left, right) => (left.createdAt < right.createdAt ? 1 : -1))
    .map(mapFounderInvite);
  return ok(items);
}

async function handleCreate(event) {
  const db = getDb();
  const inviterId = getOpenId() || 'anonymous';
  const classId = String(event.classId || '').trim();
  const inviteeUserId = String(event.inviteeUserId || '').trim();
  const inviteeNote = String(event.inviteeNote || '').trim();

  if (!classId) {
    return fail('缺少班级信息', 'BAD_REQUEST');
  }
  if (!inviteeUserId) {
    return fail('请填写对方用户ID', 'BAD_REQUEST');
  }

  let classDoc;
  try {
    const result = await db.collection(COLLECTIONS.classGroups).doc(classId).get();
    classDoc = result.data;
  } catch (error) {
    return fail('未找到待激活班级', 'NOT_FOUND', { classId });
  }

  if (classDoc.status === 'active') {
    return fail('班级已激活，无需继续发送创始人邀请', 'BAD_REQUEST', { classId });
  }
  if (!uniqStrings(classDoc.founderIds || []).includes(inviterId)) {
    return fail('仅创始人可发送联合创始人邀请', 'FORBIDDEN', { classId, inviterId });
  }

  let inviteeDoc;
  try {
    const inviteeResult = await db.collection(COLLECTIONS.users).doc(inviteeUserId).get();
    inviteeDoc = {
      _id: inviteeUserId,
      ...(inviteeResult.data || {}),
    };
  } catch (error) {
    inviteeDoc = null;
  }
  if (!inviteeDoc || !inviteeDoc._id) {
    return fail('未找到对应用户ID，请让对方从“我的”页面复制正确ID', 'NOT_FOUND', {
      inviteeUserId,
    });
  }
  if (inviteeDoc._id === inviterId) {
    return fail('不能邀请自己成为联合创始人', 'BAD_REQUEST', { classId, inviterId });
  }
  if (uniqStrings(classDoc.founderIds || []).includes(inviteeDoc._id)) {
    return fail('对方已经在创始人名单中，无需重复邀请', 'BAD_REQUEST', { classId, inviteeUserId });
  }

  const duplicateResult = await db
    .collection(COLLECTIONS.founderInvites)
    .where({
      classId,
      inviteeUserId: inviteeDoc._id,
      status: 'pending',
    })
    .limit(1)
    .get();
  if (duplicateResult.data && duplicateResult.data.length) {
    return fail('该邀请对象已在待确认列表中', 'BAD_REQUEST', mapFounderInvite(duplicateResult.data[0]));
  }

  const resolvedInviteeName = String(inviteeDoc.realName || '').trim();
  const inviteeDisplayId = inviteeUserId || inviteeDoc._id;
  const createdAt = nowIso();
  const addResult = await db.collection(COLLECTIONS.founderInvites).add({
    data: {
      classId,
      inviterId,
      inviteeName: resolvedInviteeName,
      inviteeUserId: inviteeDoc._id,
      inviteeLookupId: inviteeDisplayId,
      inviteeNote,
      status: 'pending',
      createdAt,
      updatedAt: createdAt,
    },
  });

  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: inviterId,
    title: '已发送联合创始人邀请',
    content: `${classDoc.displayName} 已向 ${inviteeDisplayId} 发起联合创始人邀请。`,
    category: 'activation',
    classId,
    action: 'open_class_pending',
    read: false,
    createdAt,
  });
  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: inviteeDoc._id,
    title: '收到联合创始人邀请',
    content: `${classDoc.displayName} 邀请你成为联合创始人，请先查看并决定是否同意。`,
    category: 'activation',
    classId,
    action: 'open_founder_invite',
    read: false,
    createdAt,
  });
  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId,
    operatorId: inviterId,
    actionType: 'founder_invite_created',
    targetId: addResult._id,
    detail: `向 ${inviteeDisplayId} 发送联合创始人邀请`,
    createdAt,
  });

  return ok(
    mapFounderInvite({
      _id: addResult._id,
      classId,
      inviterId,
      inviteeName: resolvedInviteeName,
      inviteeUserId: inviteeDoc._id,
      inviteeLookupId: inviteeDisplayId,
      inviteeNote,
      status: 'pending',
      createdAt,
    }),
  );
}

async function handleAccept(event) {
  const db = getDb();
  const inviteId = String(event.inviteId || '').trim();
  const acceptorId = getOpenId();

  if (!inviteId) {
    return fail('缺少邀请 id', 'BAD_REQUEST');
  }
  if (!acceptorId) {
    return fail('缺少微信身份，无法确认邀请', 'UNAUTHORIZED');
  }

  let inviteDoc;
  try {
    const result = await db.collection(COLLECTIONS.founderInvites).doc(inviteId).get();
    inviteDoc = result.data;
  } catch (error) {
    return fail('未找到邀请记录', 'NOT_FOUND', { inviteId });
  }

  if (inviteDoc.status === 'accepted') {
    return ok(mapFounderInvite(inviteDoc), ['Invite already accepted; accept call was treated as idempotent.']);
  }
  if (inviteDoc.status !== 'pending') {
    return fail('当前邀请状态不可确认', 'BAD_REQUEST', mapFounderInvite(inviteDoc));
  }

  const resolvedInviteeUserId = inviteDoc.inviteeUserId || '';
  if (!resolvedInviteeUserId || resolvedInviteeUserId !== acceptorId) {
    return fail('只有被邀请人本人可确认该联合创始人邀请', 'FORBIDDEN', mapFounderInvite(inviteDoc));
  }

  let classDoc;
  try {
    const result = await db.collection(COLLECTIONS.classGroups).doc(inviteDoc.classId).get();
    classDoc = result.data;
  } catch (error) {
    return fail('未找到待激活班级', 'NOT_FOUND', { classId: inviteDoc.classId });
  }

  if (classDoc.status === 'active') {
    return fail('班级已激活，无需再确认该邀请', 'BAD_REQUEST', { classId: inviteDoc.classId, inviteId });
  }

  const updatedAt = nowIso();
  const founderIds = uniqStrings([...(classDoc.founderIds || []), acceptorId]);
  await db.collection(COLLECTIONS.founderInvites).doc(inviteId).update({
    data: {
      status: 'accepted',
      inviteeUserId: resolvedInviteeUserId,
      acceptedBy: acceptorId,
      updatedAt,
    },
  });
  await db.collection(COLLECTIONS.classGroups).doc(inviteDoc.classId).update({
    data: {
      founderIds,
      updatedAt,
    },
  });

  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: inviteDoc.inviterId,
    title: '联合创始人已同意邀请',
    content: `${classDoc.displayName} 的联合创始人邀请已被接受。若创始人已达 2 位，首创始人现在可决定是否激活班级。`,
    category: 'activation',
    classId: inviteDoc.classId,
    action: 'open_class_pending',
    read: false,
    createdAt: updatedAt,
  });
  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: acceptorId,
    title: '你已同意成为联合创始人',
    content: `${classDoc.displayName} 已记录你的同意，等待首创始人决定是否正式激活班级。`,
    category: 'activation',
    classId: inviteDoc.classId,
    action: 'open_class_pending',
    read: false,
    createdAt: updatedAt,
  });

  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId: inviteDoc.classId,
    operatorId: acceptorId,
    actionType: 'founder_invite_accepted',
    targetId: inviteId,
    detail: `联合创始人邀请已确认：${inviteDoc.inviteeLookupId || inviteDoc.inviteeUserId || inviteDoc.inviteeName || '未知用户'}，等待首创始人决定是否激活`,
    createdAt: updatedAt,
  });

  return ok(
    mapFounderInvite({
      ...inviteDoc,
      _id: inviteId,
      status: 'accepted',
      inviteeUserId: resolvedInviteeUserId,
      acceptedBy: acceptorId,
    }),
  );
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'list';
    if (action === 'list') {
      return await handleList(event);
    }
    if (action === 'create') {
      return await handleCreate(event);
    }
    if (action === 'accept') {
      return await handleAccept(event);
    }
    return fail('不支持的 founderInvite action', 'BAD_REQUEST', {
      action,
      supportedActions: ['list', 'create', 'accept'],
    });
  } catch (error) {
    return fail('founderInvite 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
