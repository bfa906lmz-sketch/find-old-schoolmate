'use strict';

let cloud;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (error) {
  cloud = null;
}

const FUNCTION_NAME = 'joinRequest';
const COLLECTIONS = {
  classGroups: 'classGroups',
  memberships: 'memberships',
  joinRequests: 'joinRequests',
  notifications: 'notifications',
  auditLogs: 'auditLogs',
  users: 'users',
};

const REVIEWER_LOGIN_WINDOW_DAYS = 30;
const JOIN_REQUEST_COOLDOWN_DAYS = 7;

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

function addDays(date, days) {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

function isRecentWithinDays(value, days) {
  if (!value) {
    return false;
  }
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) {
    return false;
  }
  return Date.now() - timestamp <= days * 24 * 60 * 60 * 1000;
}

function mapJoinRequest(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    classId: doc.classId,
    applicantId: doc.applicantId,
    relationDesc: doc.relationDesc || '',
    materialsText: doc.materialsText || '',
    materialsImages: Array.isArray(doc.materialsImages) ? doc.materialsImages : [],
    status: doc.status || 'pending',
    approvalCount: Number(doc.approvalCount) || 0,
    reviewerIds: Array.isArray(doc.reviewerIds) ? doc.reviewerIds : [],
    createdAt: doc.createdAt || '',
    auditTrail: Array.isArray(doc.auditTrail) ? doc.auditTrail : [],
    cooldownUntil: doc.cooldownUntil || '',
  };
}

async function listEffectiveReviewers(db, classGroup) {
  const reviewerIds = uniqStrings(classGroup && classGroup.reviewerIds);
  if (!reviewerIds.length) {
    return [];
  }

  const membershipResult = await db
    .collection(COLLECTIONS.memberships)
    .where({
      classId: classGroup._id,
      verifiedStatus: 'verified',
    })
    .limit(100)
    .get();
  const membershipMap = new Map((membershipResult.data || []).map((item) => [String(item.userId), item]));

  const users = await Promise.all(
    reviewerIds.map(async (userId) => {
      try {
        const result = await db.collection(COLLECTIONS.users).doc(userId).get();
        return {
          id: userId,
          ...(result.data || {}),
        };
      } catch (error) {
        return undefined;
      }
    }),
  );

  return users.filter((user) => {
    if (!user) {
      return false;
    }
    const membership = membershipMap.get(String(user.id));
    const role = membership && membership.role ? String(membership.role) : '';
    const roleAllowed = ['founder', 'reviewer'].includes(role);
    return (
      roleAllowed &&
      !!membership &&
      (user.status || 'active') === 'active' &&
      !!(user.privacy && user.privacy.reviewerAvailable) &&
      isRecentWithinDays(user.lastLoginAt || user.lastActiveAt, REVIEWER_LOGIN_WINDOW_DAYS)
    );
  });
}

async function safeAdd(db, collectionName, data) {
  try {
    await db.collection(collectionName).add({ data });
  } catch (error) {
    console.warn(`${collectionName} add skipped`, error);
  }
}

async function patchUserClassIds(db, userId, classId, createdAt) {
  if (!userId || !classId) {
    return;
  }
  try {
    const result = await db.collection(COLLECTIONS.users).doc(userId).get();
    const user = result.data || {};
    const nextClassIds = uniqStrings([...(Array.isArray(user.classIds) ? user.classIds : []), classId]);
    await db.collection(COLLECTIONS.users).doc(userId).update({
      data: {
        classIds: nextClassIds,
        lastActiveAt: createdAt,
        updatedAt: createdAt,
      },
    });
  } catch (error) {
    console.warn('users patch skipped', error);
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
        role: existing.role || role,
        verifiedStatus: 'verified',
        isActive: true,
        verifiedAt: createdAt,
        updatedAt: createdAt,
      },
    });
    await patchUserClassIds(db, userId, classId, createdAt);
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
  await patchUserClassIds(db, userId, classId, createdAt);
  return addResult._id;
}

async function handleList(event) {
  const db = getDb();
  const classId = String(event.classId || '').trim();
  if (!classId) {
    return ok({
      items: [],
      rules: ['仅创始人 / 审核人且审核职责开启时可处理。', '达到 2 位有效审核人后才会真正入班。'],
    });
  }
  const result = await db.collection(COLLECTIONS.joinRequests).where({ classId }).limit(100).get();
  const items = (result.data || [])
    .sort((left, right) => (left.createdAt < right.createdAt ? 1 : -1))
    .map(mapJoinRequest);
  return ok({
    items,
    rules: [
      '仅创始人 / 审核人且审核职责开启时可处理。',
      '达到 2 位有效审核人后才会真正入班。',
      '有效审核人不足 2 位时，应优先恢复职责或补位 1 位审核人。',
      '拒绝与冷却需服务端继续落地。',
    ],
  });
}

async function handleSubmit(event) {
  const db = getDb();
  const applicantId = getOpenId() || 'anonymous';
  const classId = String(event.classId || '').trim();
  const relationDesc = String(event.relationDesc || '').trim();
  const materialsText = String(event.materialsText || '').trim();
  const materialsImages = Array.isArray(event.materialsImages)
    ? event.materialsImages.map((item) => String(item)).slice(0, 3)
    : [];

  if (!classId) {
    return fail('缺少班级信息', 'BAD_REQUEST');
  }
  if (!relationDesc) {
    return fail('请填写关系说明', 'BAD_REQUEST');
  }

  let classGroup;
  try {
    const classResult = await db.collection(COLLECTIONS.classGroups).doc(classId).get();
    classGroup = classResult.data;
  } catch (error) {
    return fail('未找到班级', 'NOT_FOUND', { classId });
  }

  if (classGroup.status !== 'active') {
    return fail('班级尚未激活，暂不能提交入班申请', 'BAD_REQUEST', { classId });
  }

  const membershipResult = await db
    .collection(COLLECTIONS.memberships)
    .where({
      classId,
      userId: applicantId,
      verifiedStatus: 'verified',
    })
    .limit(1)
    .get();
  if (membershipResult.data && membershipResult.data.length) {
    return fail('你已经是该班级成员，无需重复申请', 'BAD_REQUEST');
  }

  const pendingResult = await db
    .collection(COLLECTIONS.joinRequests)
    .where({
      classId,
      applicantId,
      status: 'pending',
    })
    .limit(1)
    .get();
  if (pendingResult.data && pendingResult.data.length) {
    return fail('你已提交过申请，请等待审核', 'BAD_REQUEST', mapJoinRequest(pendingResult.data[0]));
  }

  const cooldownResult = await db
    .collection(COLLECTIONS.joinRequests)
    .where({
      classId,
      applicantId,
      status: 'cooldown',
    })
    .limit(1)
    .get();
  if (cooldownResult.data && cooldownResult.data.length) {
    const cooldownDoc = cooldownResult.data[0];
    if (!cooldownDoc.cooldownUntil || new Date(cooldownDoc.cooldownUntil).getTime() > Date.now()) {
      return fail('你已提交过申请，请等待冷却结束', 'BAD_REQUEST', mapJoinRequest(cooldownDoc));
    }
  }

  const createdAt = nowIso();
  const auditTrail = ['已提交，等待 2 位有效审核人处理'];
  const addResult = await db.collection(COLLECTIONS.joinRequests).add({
    data: {
      classId,
      applicantId,
      relationDesc,
      materialsText,
      materialsImages,
      status: 'pending',
      approvalCount: 0,
      reviewerIds: [],
      reviewRecords: [],
      auditTrail,
      createdAt,
      updatedAt: createdAt,
    },
  });

  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId,
    operatorId: applicantId,
    actionType: 'join_request_created',
    targetId: addResult._id,
    detail: `${applicantId} 提交入班申请，当前等待 2 位有效审核人处理`,
    createdAt,
  });
  const reviewerIds = uniqStrings(classGroup.reviewerIds || []);
  await Promise.all(
    reviewerIds.length
      ? reviewerIds.map((toUserId) =>
          safeAdd(db, COLLECTIONS.notifications, {
            toUserId,
            title: '收到新的入班申请',
            content: `${classGroup.displayName || '目标班级'} 收到新的入班申请，等待两位有效审核人处理。`,
            category: 'review',
            read: false,
            createdAt,
          }),
        )
      : [
          safeAdd(db, COLLECTIONS.notifications, {
            toUserId: applicantId,
            title: '入班申请已提交',
            content: `${classGroup.displayName || '目标班级'} 当前暂无可通知审核人，请等待班级治理补位。`,
            category: 'review',
            read: false,
            createdAt,
          }),
        ],
  );

  return ok(
    mapJoinRequest({
      _id: addResult._id,
      classId,
      applicantId,
      relationDesc,
      materialsText,
      materialsImages,
      status: 'pending',
      approvalCount: 0,
      reviewerIds: [],
      createdAt,
      auditTrail,
    }),
    ['Reminder rate limiting and cooldown expiry can be hardened in a later step.'],
  );
}

async function handleReview(event) {
  const db = getDb();
  const requestId = String(event.requestId || '').trim();
  const decision = String(event.decision || 'approve').trim() || 'approve';
  const reviewerId = getOpenId() || 'anonymous';

  if (!requestId) {
    return fail('缺少申请 id', 'BAD_REQUEST');
  }
  if (!['approve', 'reject'].includes(decision)) {
    return fail('不支持的审核动作', 'BAD_REQUEST', { decision });
  }

  let requestDoc;
  try {
    const requestResult = await db.collection(COLLECTIONS.joinRequests).doc(requestId).get();
    requestDoc = requestResult.data;
  } catch (error) {
    return fail('未找到审核申请', 'NOT_FOUND', { requestId });
  }

  let classGroup;
  try {
    const classResult = await db.collection(COLLECTIONS.classGroups).doc(requestDoc.classId).get();
    classGroup = classResult.data;
  } catch (error) {
    return fail('未找到班级', 'NOT_FOUND', { classId: requestDoc.classId });
  }

  if (classGroup.status !== 'active') {
    return fail('班级尚未激活，暂不可处理入班申请', 'BAD_REQUEST', { classId: requestDoc.classId });
  }

  const effectiveReviewers = await listEffectiveReviewers(db, { ...classGroup, _id: requestDoc.classId });
  const effectiveReviewerIds = effectiveReviewers.map((item) => String(item.id));
  if (!effectiveReviewerIds.includes(reviewerId)) {
    return fail('当前身份不满足有效审核条件', 'FORBIDDEN', {
      classId: requestDoc.classId,
      reviewerId,
      effectiveReviewerIds,
    });
  }

  if (requestDoc.status !== 'pending') {
    return fail('当前申请已处理完成，无需重复审核', 'BAD_REQUEST', mapJoinRequest(requestDoc));
  }

  const existingReviewerIds = uniqStrings(requestDoc.reviewerIds || []);
  if (existingReviewerIds.includes(reviewerId)) {
    return fail('你已经处理过这条申请，需等待其他有效审核人继续', 'BAD_REQUEST', mapJoinRequest(requestDoc));
  }

  const updatedAt = nowIso();
  const auditTrail = Array.isArray(requestDoc.auditTrail) ? [...requestDoc.auditTrail] : [];
  let nextStatus = requestDoc.status || 'pending';
  let nextReviewerIds = existingReviewerIds;
  let nextApprovalCount = Number(requestDoc.approvalCount) || 0;
  let auditDetail = '';

  if (decision === 'approve') {
    nextReviewerIds = uniqStrings([...existingReviewerIds, reviewerId]);
    nextApprovalCount = nextReviewerIds.length;
    auditTrail.unshift(`审核人 ${reviewerId} 于 ${updatedAt} 执行通过`);

    if (nextApprovalCount >= 2) {
      nextStatus = 'approved';
      auditTrail.unshift('当前已获 2 / 2 位有效审核人同意');

      await ensureMembership(db, {
        classId: requestDoc.classId,
        userId: requestDoc.applicantId,
        role: 'member',
        createdAt: updatedAt,
      });

      const membershipCountResult = await db
        .collection(COLLECTIONS.memberships)
        .where({
          classId: requestDoc.classId,
          verifiedStatus: 'verified',
        })
        .get();
      const verifiedMemberCount = (membershipCountResult.data || []).length;

      await db.collection(COLLECTIONS.classGroups).doc(requestDoc.classId).update({
        data: {
          verifiedMemberCount,
          updatedAt,
        },
      });

      await safeAdd(db, COLLECTIONS.notifications, {
        toUserId: requestDoc.applicantId,
        title: '入班申请已通过',
        content: `${classGroup.displayName || '目标班级'} 的申请已达到 2 位有效审核人同意。`,
        category: 'review',
        read: false,
        createdAt: updatedAt,
      });

      auditDetail = `申请当前审核进度 ${nextApprovalCount} / 2，并已完成入班`;
    } else {
      nextStatus = 'pending';
      auditTrail.unshift(`当前已获 ${nextApprovalCount} / 2 位有效审核人同意`);
      auditDetail = `申请当前审核进度 ${nextApprovalCount} / 2`;
    }
  } else {
    const cooldownUntil = addDays(new Date(updatedAt), JOIN_REQUEST_COOLDOWN_DAYS).toISOString();
    nextStatus = 'cooldown';
    nextApprovalCount = existingReviewerIds.length;
    auditTrail.unshift(`审核人 ${reviewerId} 于 ${updatedAt} 执行驳回，冷却至 ${cooldownUntil}`);

    await safeAdd(db, COLLECTIONS.notifications, {
      toUserId: requestDoc.applicantId,
      title: '入班申请未通过',
      content: `${classGroup.displayName || '目标班级'} 的申请被驳回，需等待冷却期结束后再重试。`,
      category: 'review',
      read: false,
      createdAt: updatedAt,
    });

    auditDetail = `申请被驳回，进入 ${JOIN_REQUEST_COOLDOWN_DAYS} 天冷却期`;
    requestDoc.cooldownUntil = cooldownUntil;
  }

  await db.collection(COLLECTIONS.joinRequests).doc(requestId).update({
    data: {
      status: nextStatus,
      approvalCount: nextApprovalCount,
      reviewerIds: nextReviewerIds,
      auditTrail,
      cooldownUntil: requestDoc.cooldownUntil,
      updatedAt,
    },
  });

  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId: requestDoc.classId,
    operatorId: reviewerId,
    actionType: `join_request_${decision}`,
    targetId: requestId,
    detail: auditDetail,
    createdAt: updatedAt,
  });

  return ok(
    mapJoinRequest({
      ...requestDoc,
      _id: requestId,
      status: nextStatus,
      approvalCount: nextApprovalCount,
      reviewerIds: nextReviewerIds,
      auditTrail,
      updatedAt,
    }),
  );
}

async function handleRemind(event) {
  const db = getDb();
  const classId = String(event.classId || '').trim();
  const operatorId = getOpenId() || 'anonymous';
  if (!classId) {
    return fail('缺少班级信息', 'BAD_REQUEST');
  }

  let classGroup;
  try {
    const classResult = await db.collection(COLLECTIONS.classGroups).doc(classId).get();
    classGroup = classResult.data;
  } catch (error) {
    return fail('未找到班级', 'NOT_FOUND', { classId });
  }

  const pendingResult = await db
    .collection(COLLECTIONS.joinRequests)
    .where({ classId, status: 'pending' })
    .limit(100)
    .get();
  const pendingItems = pendingResult.data || [];
  const effectiveReviewers = await listEffectiveReviewers(db, { ...classGroup, _id: classId });
  const notifiedReviewerIds = effectiveReviewers.map((item) => String(item.id));
  const message = pendingItems.length
    ? notifiedReviewerIds.length
      ? `已向 ${notifiedReviewerIds.length} 位有效审核人发送提醒`
      : '当前无有效审核人可提醒，请先补位或恢复审核职责'
    : '当前没有待处理申请，无需发送提醒';

  await Promise.all(
    notifiedReviewerIds.map((toUserId) =>
      safeAdd(db, COLLECTIONS.notifications, {
        toUserId,
        title: '有待处理入班申请',
        content: `${classGroup.displayName || '目标班级'} 当前有 ${pendingItems.length} 条待审核申请，请尽快处理。`,
        category: 'review',
        read: false,
        createdAt: nowIso(),
      }),
    ),
  );

  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId,
    operatorId,
    actionType: 'join_request_remind',
    targetId: classId,
    detail: pendingItems.length
      ? `触发审核提醒，通知 ${notifiedReviewerIds.length} 位有效审核人`
      : '尝试触发审核提醒，但当前队列为空',
    createdAt: nowIso(),
  });

  return ok({
    notifiedReviewerIds,
    message,
    classId,
  });
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'list';
    if (action === 'list') {
      return await handleList(event);
    }
    if (action === 'submit') {
      return await handleSubmit(event);
    }
    if (action === 'review') {
      return await handleReview(event);
    }
    if (action === 'remind') {
      return await handleRemind(event);
    }
    return fail('不支持的 joinRequest action', 'BAD_REQUEST', {
      action,
      supportedActions: ['list', 'submit', 'review', 'remind'],
    });
  } catch (error) {
    return fail('joinRequest 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
