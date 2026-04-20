'use strict';

let cloud;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (error) {
  cloud = null;
}

const FUNCTION_NAME = 'governance';
const COLLECTIONS = {
  auditLogs: 'auditLogs',
  officialFeedbacks: 'officialFeedbacks',
  notifications: 'notifications',
  memberships: 'memberships',
  classGroups: 'classGroups',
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

function nowIso() {
  return new Date().toISOString();
}

function sanitizeString(value, fallback = '') {
  const text = String(value || '').trim();
  return text || fallback;
}

function sanitizeFeedbackType(value) {
  const type = sanitizeString(value);
  return ['school_duplicate', 'class_duplicate', 'wrong_school_name', 'wrong_class_info', 'misbuilt_entry'].includes(type)
    ? type
    : '';
}

function mapAuditLog(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    classId: doc.classId || '',
    operatorId: doc.operatorId || '',
    actionType: doc.actionType || '',
    targetId: doc.targetId || '',
    detail: doc.detail || '',
    createdAt: doc.createdAt || '',
  };
}

async function handleListAuditLogs(event) {
  const db = getDb();
  const classId = String(event.classId || '').trim();
  if (!classId) {
    return ok([]);
  }
  const result = await db.collection(COLLECTIONS.auditLogs).where({ classId }).limit(100).get();
  const items = (result.data || [])
    .sort((left, right) => (left.createdAt < right.createdAt ? 1 : -1))
    .map(mapAuditLog);
  return ok(items);
}

async function resolveFeedbackClassId(db, targetId, feedbackType, operatorId) {
  if (feedbackType === 'class_duplicate' || feedbackType === 'wrong_class_info' || feedbackType === 'misbuilt_entry') {
    return sanitizeString(targetId);
  }

  const membershipResult = await db
    .collection(COLLECTIONS.memberships)
    .where({
      userId: operatorId,
      verifiedStatus: 'verified',
    })
    .limit(100)
    .get();
  const memberships = membershipResult.data || [];
  if (!memberships.length) {
    return '';
  }

  const classIds = memberships.map((item) => item.classId).filter(Boolean);
  if (!classIds.length) {
    return '';
  }

  const classResult = await db.collection(COLLECTIONS.classGroups).where({ _id: db.command.in(classIds) }).limit(100).get();
  const activeClasses = (classResult.data || []).filter((item) => item.status === 'active');
  const matched = activeClasses.find((item) => item.schoolId === targetId) || activeClasses[0];
  return matched ? String(matched._id || '') : '';
}

async function handleSubmitFeedback(event) {
  const db = getDb();
  const reporterId = getOpenId();
  const targetId = sanitizeString(event.targetId);
  const feedbackType = sanitizeFeedbackType(event.feedbackType);
  const content = sanitizeString(event.content);

  if (!reporterId) {
    return fail('缺少用户身份', 'UNAUTHORIZED');
  }
  if (!targetId || !feedbackType || !content) {
    return fail('缺少治理反馈必要信息', 'BAD_REQUEST');
  }

  const createdAt = nowIso();
  const classId = await resolveFeedbackClassId(db, targetId, feedbackType, reporterId);
  const addResult = await db.collection(COLLECTIONS.officialFeedbacks).add({
    data: {
      targetId,
      feedbackType,
      reporterId,
      content,
      status: 'pending',
      createdAt,
      updatedAt: createdAt,
    },
  });

  const auditPayload = {
    operatorId: reporterId,
    actionType: `governance_feedback_${feedbackType}`,
    targetId: addResult._id,
    detail: `${reporterId} 提交治理反馈：${content.slice(0, 32)}`,
    createdAt,
  };
  if (classId) {
    auditPayload.classId = classId;
  }

  await db.collection(COLLECTIONS.auditLogs).add({ data: auditPayload });

  await db.collection(COLLECTIONS.notifications).add({
    data: {
      toUserId: 'all',
      title: '收到治理反馈',
      content: `收到新的${feedbackType}反馈，等待官方复核。`,
      category: 'system',
      read: false,
      createdAt,
    },
  });

  return ok({
    id: addResult._id,
    targetId,
    feedbackType,
    reporterId,
    content,
    status: 'pending',
    createdAt,
  });
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'listAuditLogs';
    if (action === 'listAuditLogs') {
      return await handleListAuditLogs(event);
    }
    if (action === 'submitFeedback') {
      return await handleSubmitFeedback(event);
    }
    return fail('不支持的 governance action', 'BAD_REQUEST', {
      action,
      supportedActions: ['listAuditLogs', 'submitFeedback'],
    });
  } catch (error) {
    return fail('governance 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
