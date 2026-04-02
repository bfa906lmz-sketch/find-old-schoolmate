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

function mapNotification(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    title: doc.title || '',
    content: doc.content || '',
    category: doc.category || 'system',
    createdAt: doc.createdAt || '',
    read: !!doc.read,
  };
}

async function handleList() {
  const db = getDb();
  const openid = getOpenId();
  const result = await db.collection(COLLECTIONS.notifications).limit(100).get();
  const items = (result.data || [])
    .filter((item) => !item.toUserId || item.toUserId === 'all' || item.toUserId === openid)
    .sort((left, right) => (left.createdAt < right.createdAt ? 1 : -1))
    .map(mapNotification);
  return ok(items);
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'list';
    if (action === 'list') {
      return await handleList(event);
    }
    return fail('不支持的 notification action', 'BAD_REQUEST', {
      action,
      supportedActions: ['list'],
    });
  } catch (error) {
    return fail('notification 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
