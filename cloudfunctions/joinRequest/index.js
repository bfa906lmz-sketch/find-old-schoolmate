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
    approvalCount: doc.approvalCount || 0,
    reviewerIds: Array.isArray(doc.reviewerIds) ? doc.reviewerIds : [],
    createdAt: doc.createdAt || '',
    auditTrail: Array.isArray(doc.auditTrail) ? doc.auditTrail : [],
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
    return fail('你已提交过申请，请等待冷却结束', 'BAD_REQUEST', mapJoinRequest(cooldownResult.data[0]));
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
  await safeAdd(db, COLLECTIONS.notifications, {
    toUserId: Array.isArray(classGroup.reviewerIds) && classGroup.reviewerIds.length ? classGroup.reviewerIds[0] : applicantId,
    title: '入班申请已提交',
    content: `${classGroup.displayName || '目标班级'} 收到新的入班申请，等待两位有效审核人处理。`,
    category: 'review',
    read: false,
    createdAt,
  });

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
    ['Review transaction, duplicate reviewer checks, and cooldown policies still need full server-side hardening.'],
  );
}

async function handleReview(event) {
  return ok(
    {
      requestId: String(event.requestId || '').trim(),
      decision: String(event.decision || 'approve').trim() || 'approve',
      item: null,
    },
    ['Review flow is not implemented yet; current cloud mode still relies on mock behavior here.'],
  );
}

async function handleRemind(event) {
  return ok(
    {
      notifiedReviewerIds: [],
      message: 'placeholder reminder',
      classId: String(event.classId || '').trim(),
    },
    ['Reminder rate limiting and reviewer availability checks are not implemented yet.'],
  );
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
