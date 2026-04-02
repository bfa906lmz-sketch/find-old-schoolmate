'use strict';

const FUNCTION_NAME = 'classGroup';

const TODO_BY_ACTION = {
  checkDuplicate: [
    'Load same-school candidate classes from cloud database.',
    'Normalize anchorType + anchorYear + classNumber before compare.',
    'Return duplicate candidates ranked by exact / fuzzy match confidence.',
  ],
  list: [
    'Read class groups by schoolId from cloud database instead of placeholder data.',
    'Filter by status / anchor fields on the server when query params exist.',
  ],
  getById: [
    'Fetch class group detail by _id from cloud database.',
    'Join founder / reviewer summary fields when needed.',
  ],
  create: [
    'Bind operator identity from openid instead of trusting client payload.',
    'Validate schoolId / regionId / anchorType / anchorYear / classNumber on the server.',
    'Check duplicate class rules before create.',
    'Use transaction when creating classGroup + founder membership + audit log.',
    'Write notification / audit log after create succeeds.',
  ],
  activate: [
    'Bind operator identity from openid instead of trusting client payload.',
    'Validate founder invitation / second-founder confirmation on the server.',
    'Use transaction for activation, membership updates, and class status transition.',
    'Write notification / audit log after activation succeeds.',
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

const handlers = {
  checkDuplicate: async (event) =>
    ok(
      {
        action: 'checkDuplicate',
        duplicates: [],
        candidate: {
          schoolId: event.schoolId || '',
          regionId: event.regionId || '',
          anchorType: event.anchorType || 'enrollment',
          anchorYear: event.anchorYear || null,
          classNumber: event.classNumber || null,
        },
      },
      TODO_BY_ACTION.checkDuplicate,
    ),
  list: async (event) =>
    ok(
      {
        action: 'list',
        schoolId: event.schoolId || '',
        items: [],
      },
      TODO_BY_ACTION.list,
    ),
  getById: async (event) =>
    ok(
      {
        action: 'getById',
        id: event.id || event.classId || '',
        item: null,
      },
      TODO_BY_ACTION.getById,
    ),
  create: async (event) =>
    ok(
      {
        action: 'create',
        item: null,
        duplicates: [],
        acceptedPayload: {
          schoolId: event.schoolId || '',
          regionId: event.regionId || '',
          anchorType: event.anchorType || 'enrollment',
          anchorYear: event.anchorYear || null,
          classNumber: event.classNumber || null,
          memoryHintsText: event.memoryHintsText || '',
        },
      },
      TODO_BY_ACTION.create,
    ),
  activate: async (event) =>
    ok(
      {
        action: 'activate',
        classId: event.classId || '',
        item: null,
      },
      TODO_BY_ACTION.activate,
    ),
};

exports.main = async (event = {}) => {
  const action = event.action || 'list';
  const handler = handlers[action];

  if (!handler) {
    return fail('不支持的 classGroup action', 'BAD_REQUEST', {
      action,
      supportedActions: Object.keys(handlers),
    });
  }

  return handler(event);
};
