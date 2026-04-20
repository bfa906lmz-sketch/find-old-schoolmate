'use strict';

let cloud;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (error) {
  cloud = null;
}

const FUNCTION_NAME = 'crossClassSearch';
const COLLECTIONS = {
  users: 'users',
  memberships: 'memberships',
  classGroups: 'classGroups',
  contactRequests: 'contactRequests',
  notifications: 'notifications',
  auditLogs: 'auditLogs',
};

const CONTACT_DUPLICATE_COOLDOWN_HOURS = 72;
const CONTACT_RATE_LIMIT_WINDOW_MINUTES = 10;
const CONTACT_RATE_LIMIT_MAX_IN_WINDOW = 3;
const CONTACT_DAILY_LIMIT = 10;
const CROSS_CLASS_NEARBY_YEAR_DELTA = 2;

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

function parseTime(value) {
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function isWithinHours(value, hours) {
  const timestamp = parseTime(value);
  if (!timestamp) {
    return false;
  }
  return Date.now() - timestamp < hours * 60 * 60 * 1000;
}

function isWithinMinutes(value, minutes) {
  const timestamp = parseTime(value);
  if (!timestamp) {
    return false;
  }
  return Date.now() - timestamp < minutes * 60 * 1000;
}

function maskName(name) {
  const safeName = String(name || '微信用户');
  if (safeName.length <= 1) {
    return `${safeName}_`;
  }
  if (safeName.length === 2) {
    return `${safeName[0]}_`;
  }
  return `${safeName[0]}_${safeName[safeName.length - 1]}`;
}

function scopeLabel(scope) {
  const map = {
    closed: '关闭跨班申请',
    same_school: '同校其他班',
    same_region: '同地区认证成员',
    nearby_years: '相近年份认证成员',
    all_verified: '全部认证成员',
  };
  return map[scope] || '接收范围未设置';
}

function mapContactRequest(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    fromUserId: doc.fromUserId,
    toUserId: doc.toUserId,
    sourceClassId: doc.sourceClassId,
    relationDesc: doc.relationDesc || '',
    requestType: doc.requestType || 'cross_class',
    status: doc.status || 'pending',
    createdAt: doc.createdAt || '',
  };
}

function mapCrossClassLead(params) {
  const { membership, classGroup, user } = params;
  return {
    id: `${membership._id || membership.userId}-${classGroup._id}`,
    targetUserId: membership.userId,
    schoolId: classGroup.schoolId,
    regionId: classGroup.regionId,
    classHint: classGroup.displayName,
    maskedName: maskName(user.realName),
    acceptsCrossClass: true,
    tags: [scopeLabel(user.privacy && user.privacy.crossClassScope), '可接收联系申请'],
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

async function getVerifiedMembershipsByUser(db, userId) {
  if (!userId) {
    return [];
  }
  const result = await db
    .collection(COLLECTIONS.memberships)
    .where({
      userId,
      verifiedStatus: 'verified',
    })
    .limit(100)
    .get();
  const memberships = result.data || [];
  if (!memberships.length) {
    return [];
  }
  const classIds = Array.from(new Set(memberships.map((item) => item.classId).filter(Boolean)));
  const classGroups = await Promise.all(classIds.map((classId) => getClassGroupById(db, classId)));
  const activeClassIdSet = new Set(
    classGroups.filter((item) => item && item.status === 'active').map((item) => String(item._id)),
  );
  return memberships.filter((item) => activeClassIdSet.has(String(item.classId)));
}

async function getVerifiedMembersByClassIds(db, classIds) {
  if (!classIds.length) {
    return [];
  }
  const result = await db
    .collection(COLLECTIONS.memberships)
    .where({
      classId: db.command.in(classIds),
      verifiedStatus: 'verified',
    })
    .limit(200)
    .get();
  return result.data || [];
}

async function getClassGroupById(db, classId) {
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

async function getFirstVerifiedClassForUser(db, userId) {
  const memberships = await getVerifiedMembershipsByUser(db, userId);
  if (!memberships.length) {
    return undefined;
  }
  return getClassGroupById(db, memberships[0].classId);
}

function canUseCrossClass(requesterUser, sourceClass) {
  return !!(
    requesterUser &&
    requesterUser.profileInitialized &&
    sourceClass &&
    sourceClass.status === 'active'
  );
}

function canReachByScope(params) {
  const { requesterUser, targetUser, sourceClass, targetClass } = params;
  const privacy = (targetUser && targetUser.privacy) || {};
  if (!requesterUser || !targetUser || !sourceClass || !targetClass) {
    return false;
  }
  if (!requesterUser.profileInitialized || !targetUser.profileInitialized) {
    return false;
  }
  if (!privacy.showContact || privacy.crossClassScope === 'closed') {
    return false;
  }

  switch (privacy.crossClassScope) {
    case 'same_school':
      return sourceClass.schoolId === targetClass.schoolId;
    case 'same_region':
      return sourceClass.regionId === targetClass.regionId;
    case 'nearby_years':
      return (
        sourceClass.schoolId === targetClass.schoolId &&
        Math.abs(Number(sourceClass.anchorYear) - Number(targetClass.anchorYear)) <= CROSS_CLASS_NEARBY_YEAR_DELTA
      );
    case 'all_verified':
      return true;
    default:
      return false;
  }
}

async function resolveSourceClass(db, openid, sourceClassId) {
  const memberships = await getVerifiedMembershipsByUser(db, openid);
  if (!memberships.length) {
    return undefined;
  }
  const preferredMembership = sourceClassId
    ? memberships.find((item) => item.classId === sourceClassId)
    : memberships[0];
  if (!preferredMembership) {
    return undefined;
  }
  return getClassGroupById(db, preferredMembership.classId);
}

async function handleSearch(event) {
  const db = getDb();
  const openid = getOpenId();
  const schoolId = String(event.schoolId || '').trim();
  const keyword = String(event.keyword || '').trim();
  const sourceClassId = String(event.sourceClassId || '').trim();
  if (!openid) {
    return fail('缺少用户身份', 'UNAUTHORIZED');
  }
  if (!schoolId) {
    return ok([]);
  }

  const [requesterUser, sourceClass] = await Promise.all([
    getUserDoc(db, openid),
    resolveSourceClass(db, openid, sourceClassId),
  ]);
  if (!canUseCrossClass(requesterUser, sourceClass)) {
    return fail('当前身份暂不支持跨班找人，请先完成认证并切换到已认证班级身份', 'FORBIDDEN');
  }

  const classResult = await db.collection(COLLECTIONS.classGroups).where({ schoolId, status: 'active' }).limit(100).get();
  const classGroups = classResult.data || [];
  const classMap = new Map(classGroups.map((item) => [String(item._id), item]));
  const memberships = await getVerifiedMembersByClassIds(db, classGroups.map((item) => item._id));

  const uniqueByUser = new Map();
  for (const membership of memberships) {
    if (membership.userId === openid) {
      continue;
    }
    if (uniqueByUser.has(membership.userId)) {
      continue;
    }
    uniqueByUser.set(membership.userId, membership);
  }

  const leads = [];
  for (const membership of uniqueByUser.values()) {
    const classGroup = classMap.get(String(membership.classId));
    const targetUser = await getUserDoc(db, membership.userId);
    const targetClass = await getFirstVerifiedClassForUser(db, membership.userId);
    if (!classGroup || !targetUser || !targetClass) {
      continue;
    }
    if (!canReachByScope({ requesterUser, targetUser, sourceClass, targetClass })) {
      continue;
    }
    const lead = mapCrossClassLead({ membership, classGroup, user: targetUser });
    if (
      keyword &&
      !lead.classHint.includes(keyword) &&
      !lead.maskedName.includes(keyword)
    ) {
      continue;
    }
    leads.push(lead);
  }

  return ok(leads);
}

async function handleListReachable(event) {
  return handleSearch({
    ...event,
    keyword: '',
  });
}

async function handleListContacts() {
  const db = getDb();
  const openid = getOpenId();
  if (!openid) {
    return fail('缺少用户身份', 'UNAUTHORIZED');
  }
  const result = await db.collection(COLLECTIONS.contactRequests).limit(200).get();
  const items = (result.data || [])
    .filter((item) => item.fromUserId === openid || item.toUserId === openid)
    .sort((left, right) => (left.createdAt < right.createdAt ? 1 : -1))
    .map(mapContactRequest);
  return ok(items);
}

async function handleSubmitContactRequest(event) {
  const db = getDb();
  const fromUserId = getOpenId();
  const toUserId = String(event.toUserId || '').trim();
  const sourceClassId = String(event.sourceClassId || '').trim();
  const relationDesc = String(event.relationDesc || '').trim();
  const requestType = String(event.requestType || 'cross_class').trim() || 'cross_class';

  if (!fromUserId) {
    return fail('缺少用户身份', 'UNAUTHORIZED');
  }
  if (!toUserId || !sourceClassId) {
    return fail('缺少联系申请必要信息', 'BAD_REQUEST');
  }
  if (!relationDesc) {
    return fail('请填写联系说明', 'BAD_REQUEST');
  }
  if (toUserId === fromUserId) {
    return fail('不能给自己发起联系申请', 'BAD_REQUEST');
  }

  const [requesterUser, targetUser, sourceClass, targetClass] = await Promise.all([
    getUserDoc(db, fromUserId),
    getUserDoc(db, toUserId),
    getClassGroupById(db, sourceClassId),
    getFirstVerifiedClassForUser(db, toUserId),
  ]);
  if (!requesterUser || !targetUser || !sourceClass) {
    return fail('联系申请上下文不完整', 'BAD_REQUEST');
  }

  const requesterMemberships = await getVerifiedMembershipsByUser(db, fromUserId);
  if (!requesterMemberships.some((item) => item.classId === sourceClassId)) {
    return fail('仅已认证成员可发起联系申请', 'FORBIDDEN');
  }

  if (requestType === 'cross_class') {
    if (!canUseCrossClass(requesterUser, sourceClass)) {
      return fail('当前身份暂不支持跨班找人', 'FORBIDDEN');
    }
    if (!canReachByScope({ requesterUser, targetUser, sourceClass, targetClass })) {
      return fail('目标用户当前未开放跨班联系', 'FORBIDDEN');
    }
  }

  const existingPendingResult = await db
    .collection(COLLECTIONS.contactRequests)
    .where({
      fromUserId,
      toUserId,
      sourceClassId,
      requestType,
      status: 'pending',
    })
    .limit(1)
    .get();
  if (existingPendingResult.data && existingPendingResult.data.length) {
    return fail('你已发送过待处理联系申请，请勿重复提交', 'BAD_REQUEST', mapContactRequest(existingPendingResult.data[0]));
  }

  const historyResult = await db
    .collection(COLLECTIONS.contactRequests)
    .where({ fromUserId, toUserId })
    .limit(100)
    .get();
  const history = historyResult.data || [];
  const cooldownRecord = history.find(
    (item) => item.status !== 'approved' && isWithinHours(item.createdAt, CONTACT_DUPLICATE_COOLDOWN_HOURS),
  );
  if (cooldownRecord) {
    return fail(
      `你最近已向该用户发起过联系申请，请在 ${CONTACT_DUPLICATE_COOLDOWN_HOURS} 小时冷却后再试`,
      'TOO_MANY_REQUESTS',
      mapContactRequest(cooldownRecord),
    );
  }

  const requesterHistoryResult = await db
    .collection(COLLECTIONS.contactRequests)
    .where({ fromUserId })
    .limit(200)
    .get();
  const requesterHistory = requesterHistoryResult.data || [];
  const recentWindowCount = requesterHistory.filter((item) => isWithinMinutes(item.createdAt, CONTACT_RATE_LIMIT_WINDOW_MINUTES)).length;
  if (recentWindowCount >= CONTACT_RATE_LIMIT_MAX_IN_WINDOW) {
    return fail(
      `联系申请过于频繁，请稍后再试（${CONTACT_RATE_LIMIT_WINDOW_MINUTES} 分钟内最多 ${CONTACT_RATE_LIMIT_MAX_IN_WINDOW} 次）`,
      'RATE_LIMITED',
    );
  }
  const recentDailyCount = requesterHistory.filter((item) => isWithinHours(item.createdAt, 24)).length;
  if (recentDailyCount >= CONTACT_DAILY_LIMIT) {
    return fail(`今日联系申请次数已达上限（${CONTACT_DAILY_LIMIT} 次）`, 'RATE_LIMITED');
  }

  const createdAt = nowIso();
  const addResult = await db.collection(COLLECTIONS.contactRequests).add({
    data: {
      fromUserId,
      toUserId,
      sourceClassId,
      relationDesc,
      requestType,
      status: 'pending',
      createdAt,
      updatedAt: createdAt,
    },
  });

  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId: sourceClassId,
    operatorId: fromUserId,
    actionType: `contact_request_${requestType}`,
    targetId: addResult._id,
    detail: `${fromUserId} 向 ${toUserId} 发起${requestType === 'cross_class' ? '跨班' : '本班'}联系申请`,
    createdAt,
  });
  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId,
    title: '收到联系申请',
    content: `${sourceClass.displayName || '来源班级'} 有新的${requestType === 'cross_class' ? '跨班' : '班内'}联系申请待处理。`,
    category: 'contact',
    read: false,
    createdAt,
  });

  return ok(
    mapContactRequest({
      _id: addResult._id,
      fromUserId,
      toUserId,
      sourceClassId,
      relationDesc,
      requestType,
      status: 'pending',
      createdAt,
    }),
  );
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'search';
    if (action === 'search') {
      return await handleSearch(event);
    }
    if (action === 'listReachable') {
      return await handleListReachable(event);
    }
    if (action === 'listContacts') {
      return await handleListContacts();
    }
    if (action === 'submitContactRequest') {
      return await handleSubmitContactRequest(event);
    }
    return fail('不支持的 crossClassSearch action', 'BAD_REQUEST', {
      action,
      supportedActions: ['search', 'listReachable', 'listContacts', 'submitContactRequest'],
    });
  } catch (error) {
    return fail('crossClassSearch 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
