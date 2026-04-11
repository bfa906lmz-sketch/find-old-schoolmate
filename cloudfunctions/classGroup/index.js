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

function uniqStrings(list) {
  return Array.from(new Set((Array.isArray(list) ? list : []).filter(Boolean).map((item) => String(item).trim()).filter(Boolean)));
}

function sanitizeString(value, fallback = '') {
  const text = String(value || '').trim();
  return text || fallback;
}

function sanitizeAnchorYear(value) {
  const year = Number(String(value || '').trim());
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    return 0;
  }
  return year;
}

function sanitizeClassNumber(value) {
  const classNumber = Number(String(value || '').trim());
  if (!Number.isInteger(classNumber) || classNumber <= 0 || classNumber > 99) {
    return 0;
  }
  return classNumber;
}

function sanitizeAnchorType(value) {
  const anchorType = String(value || '').trim();
  return ['enrollment', 'graduation'].includes(anchorType) ? anchorType : '';
}

function buildDisplayName(anchorType, anchorYear, classNumber) {
  const label = anchorType === 'graduation' ? '毕业' : '入学';
  return `${anchorYear} 年${label} ${classNumber} 班`;
}

function parseMemoryHints(value) {
  if (Array.isArray(value)) {
    return uniqStrings(value.map((item) => String(item).trim())).slice(0, 8);
  }
  return uniqStrings(String(value || '').split('\n').map((item) => item.trim())).slice(0, 8);
}

function mapClassGroup(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    schoolId: doc.schoolId || '',
    regionId: doc.regionId || '',
    anchorType: doc.anchorType || 'enrollment',
    anchorYear: Number(doc.anchorYear) || 0,
    classNumber: Number(doc.classNumber) || 0,
    displayName: doc.displayName || '',
    status: doc.status || 'pending_activation',
    memoryHints: Array.isArray(doc.memoryHints) ? doc.memoryHints : [],
    founderIds: uniqStrings(doc.founderIds),
    reviewerIds: uniqStrings(doc.reviewerIds),
    verifiedMemberCount: Number(doc.verifiedMemberCount) || 0,
    createdBy: doc.createdBy || '',
    createdAt: doc.createdAt || '',
    reviewSlaDays: Number(doc.reviewSlaDays) || 7,
    updatedAt: doc.updatedAt || '',
  };
}

async function safeAdd(db, collectionName, data) {
  try {
    await db.collection(collectionName).add({ data });
  } catch (error) {
    console.warn(`${collectionName} add skipped`, error);
  }
}

async function getUserDoc(db, userId) {
  if (!userId) {
    return undefined;
  }
  try {
    const result = await db.collection(COLLECTIONS.users).doc(userId).get();
    return {
      _id: userId,
      ...(result.data || {}),
    };
  } catch (error) {
    return undefined;
  }
}

async function patchUserClassIds(db, userId, classId) {
  if (!userId || !classId) {
    return;
  }
  const user = await getUserDoc(db, userId);
  if (!user) {
    return;
  }
  const nextClassIds = uniqStrings([...(Array.isArray(user.classIds) ? user.classIds : []), classId]);
  await db.collection(COLLECTIONS.users).doc(userId).update({
    data: {
      classIds: nextClassIds,
      lastActiveAt: nowIso(),
      updatedAt: nowIso(),
    },
  });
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
        role,
        verifiedStatus: 'verified',
        isActive: true,
        joinedAt: existing.joinedAt || createdAt,
        verifiedAt: existing.verifiedAt || createdAt,
        updatedAt: createdAt,
      },
    });
    await patchUserClassIds(db, userId, classId);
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
  await patchUserClassIds(db, userId, classId);
  return addResult._id;
}

async function ensureFounderMemberships(db, classId, founderIds, createdAt) {
  for (let index = 0; index < founderIds.length; index += 1) {
    const founderId = founderIds[index];
    const role = index === 0 ? 'founder' : 'reviewer';
    await ensureMembership(db, {
      classId,
      userId: founderId,
      role,
      createdAt,
    });
  }
}

async function getVerifiedMemberCount(db, classId) {
  const result = await db
    .collection(COLLECTIONS.memberships)
    .where({
      classId,
      verifiedStatus: 'verified',
    })
    .get();
  return (result.data || []).length;
}

async function loadClassGroup(db, classId) {
  if (!classId) {
    return undefined;
  }
  try {
    const result = await db.collection(COLLECTIONS.classGroups).doc(classId).get();
    return {
      _id: classId,
      ...(result.data || {}),
    };
  } catch (error) {
    return undefined;
  }
}

async function requireClassGroup(db, classId) {
  const doc = await loadClassGroup(db, classId);
  if (!doc) {
    throw new Error(`classGroup not found: ${classId}`);
  }
  return doc;
}

async function handleList(event) {
  const db = getDb();
  const schoolId = sanitizeString(event.schoolId);
  const regionId = sanitizeString(event.regionId);
  let query = db.collection(COLLECTIONS.classGroups);
  if (schoolId) {
    query = query.where({ schoolId });
  } else if (regionId) {
    query = query.where({ regionId });
  }
  const result = await query.limit(100).get();
  const items = (result.data || [])
    .sort((left, right) => (left.createdAt < right.createdAt ? 1 : -1))
    .map(mapClassGroup);
  return ok(items);
}

async function handleGetById(event) {
  const db = getDb();
  const classId = sanitizeString(event.id || event.classId);
  if (!classId) {
    return fail('缺少班级 id', 'BAD_REQUEST');
  }
  const doc = await loadClassGroup(db, classId);
  if (!doc) {
    return fail('未找到班级', 'NOT_FOUND', { classId });
  }
  return ok(mapClassGroup(doc));
}

async function handleCreate(event) {
  const db = getDb();
  const openid = getOpenId() || 'anonymous';
  const schoolId = sanitizeString(event.schoolId);
  const regionId = sanitizeString(event.regionId);
  const anchorType = sanitizeAnchorType(event.anchorType);
  const anchorYear = sanitizeAnchorYear(event.anchorYear);
  const classNumber = sanitizeClassNumber(event.classNumber);
  const memoryHints = parseMemoryHints(event.memoryHints || event.memoryHintsText);
  const displayName = sanitizeString(event.displayName || event.className) || buildDisplayName(anchorType, anchorYear, classNumber);

  if (!schoolId) {
    return fail('缺少学校信息', 'BAD_REQUEST');
  }
  if (!anchorType) {
    return fail('请填写有效锚点类型', 'BAD_REQUEST');
  }
  if (!anchorYear) {
    return fail('请填写有效届别年份', 'BAD_REQUEST');
  }
  if (!classNumber) {
    return fail('请填写有效班级序号', 'BAD_REQUEST');
  }

  const duplicateResult = await db
    .collection(COLLECTIONS.classGroups)
    .where({ schoolId, anchorType, anchorYear, classNumber })
    .limit(1)
    .get();
  if (duplicateResult.data && duplicateResult.data.length) {
    return fail('该班级已存在，请勿重复创建', 'DUPLICATE', mapClassGroup(duplicateResult.data[0]));
  }

  const createdAt = nowIso();
  const founderIds = [openid];
  const reviewerIds = [openid];
  const addResult = await db.collection(COLLECTIONS.classGroups).add({
    data: {
      schoolId,
      regionId,
      anchorType,
      anchorYear,
      classNumber,
      displayName,
      memoryHints,
      reviewSlaDays: 7,
      status: 'pending_activation',
      founderIds,
      reviewerIds,
      verifiedMemberCount: 1,
      createdBy: openid,
      createdAt,
      updatedAt: createdAt,
    },
  });

  await ensureMembership(db, {
    classId: addResult._id,
    userId: openid,
    role: 'founder',
    createdAt,
  });

  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId: addResult._id,
    operatorId: openid,
    actionType: 'class_group_created',
    targetId: addResult._id,
    detail: `创建班级：${displayName}，当前状态为待激活`,
    createdAt,
  });
  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: openid,
    title: '班级已创建',
    content: `${displayName} 已创建，请继续邀请至少 1 位联合创始人同意；达到 2 位创始人后再由你决定是否激活。`,
    category: 'class_group',
    read: false,
    classId: addResult._id,
    action: 'open_class_pending',
    createdAt,
  });

  return ok(mapClassGroup({
    _id: addResult._id,
    schoolId,
    regionId,
    anchorType,
    anchorYear,
    classNumber,
    displayName,
    memoryHints,
    reviewSlaDays: 7,
    status: 'pending_activation',
    founderIds,
    reviewerIds,
    verifiedMemberCount: 1,
    createdBy: openid,
    createdAt,
    updatedAt: createdAt,
  }));
}

async function handleActivate(event) {
  const db = getDb();
  const openid = getOpenId() || 'anonymous';
  const classId = sanitizeString(event.classId || event.id);
  if (!classId) {
    return fail('缺少班级 id', 'BAD_REQUEST');
  }

  let classGroup;
  try {
    classGroup = await requireClassGroup(db, classId);
  } catch (error) {
    return fail('未找到班级', 'NOT_FOUND', { classId });
  }

  const founderIds = uniqStrings(classGroup.founderIds);
  if (!founderIds.includes(openid)) {
    return fail('仅创始人可激活班级', 'FORBIDDEN', { classId, founderIds });
  }
  if ((classGroup.createdBy || '') !== openid) {
    return fail('只有首创始人可决定是否激活班级', 'FORBIDDEN', {
      classId,
      createdBy: classGroup.createdBy || '',
      operatorId: openid,
    });
  }
  if (founderIds.length < 2) {
    return fail('创始人至少达到 2 位后才能激活', 'BAD_REQUEST', {
      classId,
      founderIds,
      founderCount: founderIds.length,
    });
  }

  const updatedAt = nowIso();
  const reviewerIds = uniqStrings([...(classGroup.reviewerIds || []), ...founderIds]).slice(0, 20);

  await ensureFounderMemberships(db, classId, founderIds, updatedAt);
  const verifiedMemberCount = await getVerifiedMemberCount(db, classId);

  await db.collection(COLLECTIONS.classGroups).doc(classId).update({
    data: {
      status: 'active',
      founderIds,
      reviewerIds,
      verifiedMemberCount,
      activatedAt: updatedAt,
      updatedAt,
    },
  });

  await Promise.all(
    founderIds.map((toUserId) =>
      safeAdd(db, COLLECTIONS.notifications, {
        toUserId,
        title: '班级已激活',
        content: `${classGroup.displayName || '目标班级'} 已由首创始人正式激活，可开始处理入班申请。`,
        category: 'class_group',
        read: false,
        classId,
        action: 'open_class_pending',
        createdAt: updatedAt,
      }),
    ),
  );
  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId,
    operatorId: openid,
    actionType: 'class_group_activated',
    targetId: classId,
    detail: `班级已激活，创始人数 ${founderIds.length}，审核人数 ${reviewerIds.length}`,
    createdAt: updatedAt,
  });

  return ok(mapClassGroup({
    ...classGroup,
    _id: classId,
    status: 'active',
    founderIds,
    reviewerIds,
    verifiedMemberCount,
    updatedAt,
  }));
}

async function handlePromoteReviewer(event) {
  const db = getDb();
  const openid = getOpenId() || 'anonymous';
  const classId = sanitizeString(event.classId || event.id);
  const targetUserId = sanitizeString(event.targetUserId || event.userId);
  if (!classId || !targetUserId) {
    return fail('缺少班级或目标成员信息', 'BAD_REQUEST');
  }

  let classGroup;
  try {
    classGroup = await requireClassGroup(db, classId);
  } catch (error) {
    return fail('未找到班级', 'NOT_FOUND', { classId });
  }

  const founderIds = uniqStrings(classGroup.founderIds);
  if (!founderIds.includes(openid)) {
    return fail('仅创始人可提升审核人', 'FORBIDDEN', { classId, founderIds });
  }

  const membershipResult = await db
    .collection(COLLECTIONS.memberships)
    .where({
      classId,
      userId: targetUserId,
      verifiedStatus: 'verified',
    })
    .limit(1)
    .get();
  if (!membershipResult.data || !membershipResult.data.length) {
    return fail('仅已认证成员可提升为审核人', 'BAD_REQUEST', { classId, targetUserId });
  }

  const updatedAt = nowIso();
  await db.collection(COLLECTIONS.memberships).doc(membershipResult.data[0]._id).update({
    data: {
      role: 'reviewer',
      updatedAt,
    },
  });

  const reviewerIds = uniqStrings([...(classGroup.reviewerIds || []), targetUserId]);
  await db.collection(COLLECTIONS.classGroups).doc(classId).update({
    data: {
      reviewerIds,
      updatedAt,
    },
  });

  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: targetUserId,
    title: '你已被设为审核人',
    content: `${classGroup.displayName || '目标班级'} 已将你设为审核人。`,
    category: 'class_group',
    read: false,
    createdAt: updatedAt,
  });
  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId,
    operatorId: openid,
    actionType: 'class_group_promote_reviewer',
    targetId: targetUserId,
    detail: `将成员 ${targetUserId} 提升为审核人`,
    createdAt: updatedAt,
  });

  return ok({
    classId,
    reviewerIds,
    promotedUserId: targetUserId,
  });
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
