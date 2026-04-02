'use strict';

const FUNCTION_NAME = 'school';

const TODO_BY_ACTION = {
  search: [
    'Load schools from cloud database instead of placeholder payloads.',
    'Normalize keyword / aliases on the server.',
    'Apply region + verifyStatus filtering on the server.',
  ],
  getById: [
    'Fetch school detail by _id from cloud database.',
    'Return canonical aliases / formerNames fields.',
  ],
  verify: [
    'Bind operator identity from openid instead of trusting client payload.',
    'Run duplicate / fuzzy-name detection before deciding verifyStatus.',
    'Persist verification suggestion or moderation task when confidence is low.',
    'Write audit log for school verification decisions.',
  ],
  create: [
    'Bind operator identity from openid instead of trusting client payload.',
    'Validate regionId / schoolType / schoolName on the server.',
    'Check dedupe rules before create.',
    'Use transaction when create also needs audit log / notification side effects.',
    'Write audit log and optional governance notification after creation.',
  ],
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

function buildVerifyPreview(event) {
  const schoolName = (event.schoolName || '').trim();
  const verifyStatus = /实验|一中|中学|小学/.test(schoolName) ? 'verified' : 'pending_review';
  return {
    action: 'verify',
    regionId: event.regionId || '',
    schoolName,
    schoolType: event.schoolType || 'other',
    verifyStatus,
    normalizedAliases: [],
    acceptedPayload: {
      regionId: event.regionId || '',
      schoolName,
      schoolType: event.schoolType || 'other',
      remark: event.remark || '',
    },
  };
}

const handlers = {
  search: async (event) =>
    ok(
      {
        action: 'search',
        keyword: (event.keyword || '').trim(),
        regionId: event.regionId || '',
        items: [],
      },
      TODO_BY_ACTION.search,
    ),
  getById: async (event) =>
    ok(
      {
        action: 'getById',
        id: event.id || '',
        item: null,
      },
      TODO_BY_ACTION.getById,
    ),
  verify: async (event) => ok(buildVerifyPreview(event), TODO_BY_ACTION.verify),
  create: async (event) =>
    ok(
      {
        action: 'create',
        item: null,
        verifyPreview: buildVerifyPreview(event),
      },
      TODO_BY_ACTION.create,
    ),
};

exports.main = async (event = {}) => {
  const action = event.action || 'verify';
  const handler = handlers[action];

  if (!handler) {
    return fail('不支持的 school action', 'BAD_REQUEST', {
      action,
      supportedActions: Object.keys(handlers),
    });
  }

  return handler(event);
};
