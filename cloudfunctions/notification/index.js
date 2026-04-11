'use strict';

let cloud;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (error) {
  cloud = null;
}

const FUNCTION_NAME = 'notification';
const COLLECTIONS = {
  notifications: 'notifications',
};

const DEFAULT_LIMIT = 100;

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

function sanitizeString(value, fallback = '') {
  const text = String(value || '').trim();
  return text || fallback;
}

function sanitizeCategory(value) {
  const category = sanitizeString(value, 'system');
  return ['review', 'system', 'contact', 'activation', 'class_group'].includes(category) ? category : 'system';
}

function mapNotification(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    title: doc.title || '',
    content: doc.content || '',
    category: sanitizeCategory(doc.category),
    classId: doc.classId || '',
    action: doc.action || '',
    createdAt: doc.createdAt || '',
    read: !!doc.read,
  };
}

async function handleList(event = {}) {
  const db = getDb();
  const openid = getOpenId();
  const limit = Number(event.limit) > 0 ? Math.min(Number(event.limit), DEFAULT_LIMIT) : DEFAULT_LIMIT;
  const result = await db.collection(COLLECTIONS.notifications).limit(limit).get();
  const items = (result.data || [])
    .filter((item) => !item.toUserId || item.toUserId === 'all' || item.toUserId === openid)
    .sort((left, right) => (left.createdAt < right.createdAt ? 1 : -1))
    .map(mapNotification);
  return ok(items);
}

async function handleMarkRead(event = {}) {
  const db = getDb();
  const openid = getOpenId();
  const notificationId = sanitizeString(event.notificationId || event.id);
  if (!notificationId) {
    return fail('缺少通知 id', 'BAD_REQUEST');
  }

  let doc;
  try {
    const result = await db.collection(COLLECTIONS.notifications).doc(notificationId).get();
    doc = {
      _id: notificationId,
      ...(result.data || {}),
    };
  } catch (error) {
    return fail('未找到通知', 'NOT_FOUND', { notificationId });
  }

  if (doc.toUserId && doc.toUserId !== 'all' && doc.toUserId !== openid) {
    return fail('无权操作该通知', 'FORBIDDEN', { notificationId });
  }

  await db.collection(COLLECTIONS.notifications).doc(notificationId).update({
    data: {
      read: true,
      readAt: new Date().toISOString(),
    },
  });

  return ok({
    id: notificationId,
    read: true,
  });
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'list';
    if (action === 'list') {
      return await handleList(event);
    }
    if (action === 'markRead') {
      return await handleMarkRead(event);
    }
    return fail('不支持的 notification action', 'BAD_REQUEST', {
      action,
      supportedActions: ['list', 'markRead'],
    });
  } catch (error) {
    return fail('notification 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
