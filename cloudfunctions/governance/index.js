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

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'listAuditLogs';
    if (action === 'listAuditLogs') {
      return await handleListAuditLogs(event);
    }
    return fail('不支持的 governance action', 'BAD_REQUEST', {
      action,
      supportedActions: ['listAuditLogs'],
    });
  } catch (error) {
    return fail('governance 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
