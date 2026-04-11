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

function sanitizePhone(value) {
  return String(value || '').replace(/\D+/g, '');
}

function maskPhone(value) {
  const phone = sanitizePhone(value);
  if (phone.length < 7) {
    return '';
  }
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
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
    inviteePhoneMasked: doc.inviteePhoneMasked || '',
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

async function ensureMembership(db, params) {
  const { classId, userId, role, createdAt } = params;
  const result = await db.collection(COLLECTIONS.memberships).where({ classId, userId }).limit(1).get();

  if (result.data && result.data.length) {
    const existing = result.data[0];
    await db.collection(COLLECTIONS.memberships).doc(existing._id).update({
      data: {
        role: existing.role === 'founder' ? 'founder' : role,
        verifiedStatus: 'verified',
        isActive: true,
        verifiedAt: createdAt,
        updatedAt: createdAt,
      },
    });
    return existing._id;
  }

  const addResult = await db.collection(COLLECTIONS.memberships).add({
    data: {
      userId,
      classId,
      role,
      verifiedStatus: 'verified',
      isActive: true,
      joinedAt: createdAt,
      verifiedAt: createdAt,
      createdAt,
      updatedAt: createdAt,
    },
  });
  return addResult._id;
}

async function activateClassIfReady(db, classDoc, secondFounderId, updatedAt) {
  const founderIds = uniqStrings([...(classDoc.founderIds || []), secondFounderId]);
  const reviewerIds = uniqStrings([...(classDoc.reviewerIds || []), secondFounderId]);
  const verifiedMemberCount = Math.max(Number(classDoc.verifiedMemberCount) || 0, founderIds.length, 2);

  await db.collection(COLLECTIONS.classGroups).doc(classDoc._id).update({
    data: {
      status: 'active',
      founderIds,
      reviewerIds,
      verifiedMemberCount,
      updatedAt,
    },
  });

  await ensureMembership(db, {
    classId: classDoc._id,
    userId: secondFounderId,
    role: 'founder',
    createdAt: updatedAt,
  });

  await Promise.all(
    founderIds.map((founderId) =>
      safeAdd(db, COLLECTIONS.notifications, {
        toUserId: founderId,
        title: '班级已激活',
        content: `${classDoc.displayName} 已满足双创始人确认，可开放正式入班审核。`,
        category: 'activation',
        read: false,
        createdAt: updatedAt,
      }),
    ),
  );

  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId: classDoc._id,
    operatorId: secondFounderId,
    actionType: 'class_group_activated',
    targetId: classDoc._id,
    detail: `${classDoc.displayName} 已由共同创始人确认并激活`,
    createdAt: updatedAt,
  });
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
  const inviteePhone = sanitizePhone(event.inviteePhone);
  const inviteeName = String(event.inviteeName || '').trim();
  const inviteeNote = String(event.inviteeNote || '').trim();

  if (!classId) {
    return fail('缺少班级信息', 'BAD_REQUEST');
  }
  if (!inviteePhone) {
    return fail('请填写对方测试手机号', 'BAD_REQUEST');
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
    return fail('仅创始人可发送共同创始人邀请', 'FORBIDDEN', { classId, inviterId });
  }

  const inviteeResult = await db.collection(COLLECTIONS.users).where({ phoneTestValue: inviteePhone }).limit(1).get();
  const inviteeDoc = inviteeResult.data && inviteeResult.data[0];
  if (!inviteeDoc || !inviteeDoc._id) {
    return fail('未找到对应手机号的用户，请确认对方已完成测试手机号绑定', 'NOT_FOUND', {
      inviteePhoneMasked: maskPhone(inviteePhone),
    });
  }
  if (inviteeDoc._id === inviterId) {
    return fail('不能邀请自己成为第二创始人', 'BAD_REQUEST', { classId, inviterId });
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

  const resolvedInviteeName = inviteeName || inviteeDoc.realName || '';
  const createdAt = nowIso();
  const addResult = await db.collection(COLLECTIONS.founderInvites).add({
    data: {
      classId,
      inviterId,
      inviteeName: resolvedInviteeName,
      inviteeUserId: inviteeDoc._id,
      inviteePhoneMasked: maskPhone(inviteePhone),
      inviteeNote,
      status: 'pending',
      createdAt,
      updatedAt: createdAt,
    },
  });

  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: inviterId,
    title: '已发送共同创始人邀请',
    content: `${classDoc.displayName} 已向 ${resolvedInviteeName} 发起确认邀请。`,
    category: 'activation',
    read: false,
    createdAt,
  });
  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: inviteeDoc._id,
    title: '收到共同创始人邀请',
    content: `${classDoc.displayName} 邀请你确认成为共同创始人。`,
    category: 'activation',
    read: false,
    createdAt,
  });
  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId,
    operatorId: inviterId,
    actionType: 'founder_invite_created',
    targetId: addResult._id,
    detail: `向 ${resolvedInviteeName || `手机号尾号${inviteePhone.slice(-4)}`} 发送共同创始人邀请`,
    createdAt,
  });

  return ok(
    mapFounderInvite({
      _id: addResult._id,
      classId,
      inviterId,
      inviteeName: resolvedInviteeName,
      inviteeUserId: inviteeDoc._id,
      inviteePhoneMasked: maskPhone(inviteePhone),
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

  let resolvedInviteeUserId = inviteDoc.inviteeUserId || '';
  if (!resolvedInviteeUserId) {
    let acceptorUserDoc;
    try {
      const result = await db.collection(COLLECTIONS.users).doc(acceptorId).get();
      acceptorUserDoc = result.data || {};
    } catch (error) {
      return fail('该邀请来自旧版本流程，请由创始人重新发起新邀请', 'BAD_REQUEST', mapFounderInvite(inviteDoc));
    }
    if ((acceptorUserDoc.realName || '') !== (inviteDoc.inviteeName || '')) {
      return fail('只有被邀请人本人可确认该共同创始人邀请', 'FORBIDDEN', mapFounderInvite(inviteDoc));
    }
    resolvedInviteeUserId = acceptorId;
  }
  if (resolvedInviteeUserId !== acceptorId) {
    return fail('只有被邀请人本人可确认该共同创始人邀请', 'FORBIDDEN', mapFounderInvite(inviteDoc));
  }

  let classDoc;
  try {
    const result = await db.collection(COLLECTIONS.classGroups).doc(inviteDoc.classId).get();
    classDoc = result.data;
  } catch (error) {
    return fail('未找到待激活班级', 'NOT_FOUND', { classId: inviteDoc.classId });
  }

  if (classDoc.status === 'active') {
    await db.collection(COLLECTIONS.founderInvites).doc(inviteId).update({
      data: {
        status: 'accepted',
        inviteeUserId: resolvedInviteeUserId,
        acceptedBy: acceptorId,
        updatedAt: nowIso(),
      },
    });
    return ok(
      mapFounderInvite({
        ...inviteDoc,
        _id: inviteId,
        status: 'accepted',
        inviteeUserId: resolvedInviteeUserId,
        acceptedBy: acceptorId,
      }),
      ['Invite accepted after class was already active; class state left unchanged.'],
    );
  }

  const updatedAt = nowIso();
  await db.collection(COLLECTIONS.founderInvites).doc(inviteId).update({
    data: {
      status: 'accepted',
      inviteeUserId: resolvedInviteeUserId,
      acceptedBy: acceptorId,
      updatedAt,
    },
  });

  await activateClassIfReady(db, { ...classDoc, _id: classDoc._id || inviteDoc.classId }, acceptorId, updatedAt);

  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId: inviteDoc.classId,
    operatorId: acceptorId,
    actionType: 'founder_invite_accepted',
    targetId: inviteId,
    detail: `共同创始人邀请已确认：${inviteDoc.inviteeName}`,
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
