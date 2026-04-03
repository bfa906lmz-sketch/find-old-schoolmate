'use strict';

let cloud;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (error) {
  cloud = null;
}

const FUNCTION_NAME = 'classGroup';
const COLLECTIONS = {
  classGroups: 'classGroups',
  memberships: 'memberships',
  notifications: 'notifications',
  auditLogs: 'auditLogs',
  users: 'users',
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

function anchorLabel(anchorType, anchorYear, classNumber) {
  const label = anchorType === 'graduation' ? '毕业' : '入学';
  return `${anchorYear} 年${label} ${classNumber} 班`;
}

function parseMemoryHints(memoryHintsText) {
  return String(memoryHintsText || '')
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);
}

function uniqStrings(list) {
  return Array.from(new Set((Array.isArray(list) ? list : []).filter(Boolean).map((item) => String(item))));
}

function mapClassGroup(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    schoolId: doc.schoolId,
    regionId: doc.regionId,
    anchorType: doc.anchorType,
    anchorYear: doc.anchorYear,
    classNumber: doc.classNumber,
    displayName: doc.displayName,
    status: doc.status,
    memoryHints: Array.isArray(doc.memoryHints) ? doc.memoryHints : [],
    verifiedMemberCount: doc.verifiedMemberCount || 0,
    founderIds: Array.isArray(doc.founderIds) ? doc.founderIds : [],
    reviewerIds: Array.isArray(doc.reviewerIds) ? doc.reviewerIds : [],
    createdBy: doc.createdBy || '',
    createdAt: doc.createdAt || '',
    reviewSlaDays: doc.reviewSlaDays || 7,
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
  const result = await db
    .collection(COLLECTIONS.memberships)
    .where({ classId, userId })
    .limit(1)
    .get();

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

async function handleList(event) {
  const db = getDb();
  const schoolId = String(event.schoolId || '').trim();
  if (!schoolId) {
    return ok([]);
  }
  const result = await db.collection(COLLECTIONS.classGroups).where({ schoolId }).limit(100).get();
  return ok((result.data || []).map(mapClassGroup));
}

async function handleGetById(event) {
  const id = String(event.id || event.classId || '').trim();
  if (!id) {
    return fail('缺少班级 id', 'BAD_REQUEST');
  }
  try {
    const db = getDb();
    const result = await db.collection(COLLECTIONS.classGroups).doc(id).get();
    return ok(mapClassGroup(result.data));
  } catch (error) {
    return fail('未找到班级', 'NOT_FOUND', { id });
  }
}

async function handleCreate(event) {
  const db = getDb();
  const openid = getOpenId();
  const schoolId = String(event.schoolId || '').trim();
  const regionId = String(event.regionId || '').trim();
  const anchorType = String(event.anchorType || 'enrollment').trim() || 'enrollment';
  const anchorYear = Number(event.anchorYear);
  const classNumber = Number(event.classNumber);
  const memoryHints = parseMemoryHints(event.memoryHintsText);

  if (!schoolId || !regionId) {
    return fail('请先确认学校和地域', 'BAD_REQUEST');
  }
  if (!anchorYear || !classNumber) {
    return fail('请填写有效的年份和班级号', 'BAD_REQUEST');
  }
  if (!memoryHints.length) {
    return fail('请至少填写 1 条公开记忆线索', 'BAD_REQUEST');
  }

  const duplicateResult = await db
    .collection(COLLECTIONS.classGroups)
    .where({ schoolId, anchorType, anchorYear, classNumber })
    .limit(10)
    .get();
  const duplicates = (duplicateResult.data || []).map(mapClassGroup);
  if (duplicates.length) {
    return ok({ item: undefined, duplicates }, ['Duplicate class candidates returned from cloud database.']);
  }

  const createdAt = nowIso();
  const displayName = anchorLabel(anchorType, anchorYear, classNumber);
  const founderId = openid || 'anonymous';
  const addResult = await db.collection(COLLECTIONS.classGroups).add({
    data: {
      schoolId,
      regionId,
      anchorType,
      anchorYear,
      classNumber,
      displayName,
      status: 'pending_activation',
      memoryHints,
      verifiedMemberCount: 1,
      founderIds: [founderId],
      reviewerIds: [founderId],
      createdBy: founderId,
      createdAt,
      updatedAt: createdAt,
      reviewSlaDays: 7,
    },
  });

  await db.collection(COLLECTIONS.memberships).add({
    data: {
      userId: founderId,
      classId: addResult._id,
      role: 'founder',
      verifiedStatus: 'verified',
      isActive: true,
      joinedAt: createdAt,
      verifiedAt: createdAt,
      createdAt,
      updatedAt: createdAt,
    },
  });

  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: founderId,
    title: '班级已创建，等待激活',
    content: `${displayName} 已创建成功，请继续邀请至少 1 位共同创始人确认。`,
    category: 'activation',
    read: false,
    createdAt,
  });
  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId: addResult._id,
    operatorId: founderId,
    actionType: 'class_group_created',
    targetId: addResult._id,
    detail: `创建班级：${displayName}`,
    createdAt,
  });

  return ok(
    {
      item: mapClassGroup({
        _id: addResult._id,
        schoolId,
        regionId,
        anchorType,
        anchorYear,
        classNumber,
        displayName,
        status: 'pending_activation',
        memoryHints,
        verifiedMemberCount: 1,
        founderIds: [founderId],
        reviewerIds: [founderId],
        createdBy: founderId,
        createdAt,
        reviewSlaDays: 7,
      }),
      duplicates: [],
    },
    ['Activation transaction and second-founder confirmation still need full server-side hardening.'],
  );
}

async function handleActivate(event) {
  const db = getDb();
  const classId = String(event.classId || '').trim();
  const activatorId = String(event.secondFounderId || '').trim() || getOpenId() || 'anonymous';

  if (!classId) {
    return fail('缺少班级 id', 'BAD_REQUEST');
  }

  let classDoc;
  try {
    const result = await db.collection(COLLECTIONS.classGroups).doc(classId).get();
    classDoc = result.data;
  } catch (error) {
    return fail('未找到班级', 'NOT_FOUND', { classId });
  }

  if (classDoc.status === 'active') {
    return ok(mapClassGroup(classDoc), ['Class already active; activation call was treated as idempotent.']);
  }

  const founderIds = uniqStrings([...(classDoc.founderIds || []), activatorId]);
  if (founderIds.length < 2) {
    return fail('班级仍缺少第二位共同创始人确认', 'PRECONDITION_FAILED', {
      classId,
      founderCount: founderIds.length,
    });
  }

  const reviewerIds = uniqStrings([...(classDoc.reviewerIds || []), activatorId]);
  const updatedAt = nowIso();
  const verifiedMemberCount = Math.max(Number(classDoc.verifiedMemberCount) || 0, founderIds.length, 2);

  await db.collection(COLLECTIONS.classGroups).doc(classId).update({
    data: {
      status: 'active',
      founderIds,
      reviewerIds,
      verifiedMemberCount,
      updatedAt,
    },
  });

  await ensureMembership(db, {
    classId,
    userId: activatorId,
    role: 'reviewer',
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
    classId,
    operatorId: activatorId,
    actionType: 'class_group_activated',
    targetId: classId,
    detail: `${classDoc.displayName} 已由第 ${founderIds.length} 位共同创始人确认并激活`,
    createdAt: updatedAt,
  });

  return ok(
    mapClassGroup({
      ...classDoc,
      _id: classId,
      status: 'active',
      founderIds,
      reviewerIds,
      verifiedMemberCount,
      updatedAt,
    }),
  );
}

async function handlePromoteReviewer(event) {
  const db = getDb();
  const classId = String(event.classId || '').trim();
  const userId = String(event.userId || '').trim();
  const operatorId = getOpenId() || 'anonymous';
  if (!classId || !userId) {
    return fail('缺少班级或成员信息', 'BAD_REQUEST');
  }

  let classDoc;
  try {
    const result = await db.collection(COLLECTIONS.classGroups).doc(classId).get();
    classDoc = result.data;
  } catch (error) {
    return fail('未找到班级', 'NOT_FOUND', { classId });
  }

  const operatorMembership = await db
    .collection(COLLECTIONS.memberships)
    .where({ classId, userId: operatorId, verifiedStatus: 'verified' })
    .limit(1)
    .get();
  const operatorRole = operatorMembership.data && operatorMembership.data.length ? operatorMembership.data[0].role : '';
  const canManage = ['founder', 'reviewer'].includes(operatorRole);
  if (!canManage) {
    return fail('当前身份不可执行审核人补位', 'FORBIDDEN', { classId, operatorId });
  }

  const candidateMembership = await db
    .collection(COLLECTIONS.memberships)
    .where({ classId, userId, verifiedStatus: 'verified' })
    .limit(1)
    .get();
  if (!candidateMembership.data || !candidateMembership.data.length) {
    return fail('仅已认证成员可补位为审核人', 'BAD_REQUEST', { classId, userId });
  }
  if ((classDoc.reviewerIds || []).includes(userId)) {
    return fail('该成员已在审核人列表中', 'BAD_REQUEST', { classId, userId });
  }

  const reviewerIds = uniqStrings([...(classDoc.reviewerIds || []), userId]);
  const updatedAt = nowIso();
  await db.collection(COLLECTIONS.classGroups).doc(classId).update({
    data: {
      reviewerIds,
      updatedAt,
    },
  });
  await ensureMembership(db, {
    classId,
    userId,
    role: 'reviewer',
    createdAt: updatedAt,
  });
  try {
    const userResult = await db.collection(COLLECTIONS.users).doc(userId).get();
    const userDoc = userResult.data || {};
    await db.collection(COLLECTIONS.users).doc(userId).update({
      data: {
        privacy: {
          ...(userDoc.privacy || {}),
          reviewerAvailable: true,
        },
        updatedAt,
      },
    });
  } catch (error) {
    console.warn('user reviewerAvailable update skipped', error);
  }
  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId,
    operatorId,
    actionType: 'reviewer_backfill',
    targetId: userId,
    detail: `${operatorId} 已将 ${userId} 补位为审核人`,
    createdAt: updatedAt,
  });
  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: userId,
    title: '你已被补位为审核人',
    content: `${classDoc.displayName} 已将你补位为审核人，请关注待处理申请。`,
    category: 'review',
    read: false,
    createdAt: updatedAt,
  });

  return ok(
    mapClassGroup({
      ...classDoc,
      _id: classId,
      reviewerIds,
      updatedAt,
    }),
    ['Reviewer backfill still needs stricter server-side approval workflow if product rules change.'],
  );
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'list';
    if (action === 'list') {
      return await handleList(event);
    }
    if (action === 'getById') {
      return await handleGetById(event);
    }
    if (action === 'create') {
      return await handleCreate(event);
    }
    if (action === 'activate') {
      return await handleActivate(event);
    }
    if (action === 'promoteReviewer') {
      return await handlePromoteReviewer(event);
    }
    return fail('不支持的 classGroup action', 'BAD_REQUEST', {
      action,
      supportedActions: ['list', 'getById', 'create', 'activate', 'promoteReviewer'],
    });
  } catch (error) {
    return fail('classGroup 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
