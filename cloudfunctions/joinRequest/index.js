'use strict';

const FUNCTION_NAME = 'joinRequest';

const TODO_BY_ACTION = {
  submit: [
    'Bind applicant identity from openid instead of trusting client payload.',
    'Validate classId / relationDesc / materials payload on the server.',
    'Reject duplicate pending requests and already-member applicants.',
    'Use transaction when create also updates audit log / notification side effects.',
    'Write notification / audit log after submit succeeds.',
  ],
  list: [
    'Read join requests from cloud database instead of placeholder data.',
    'Return queue rules together with request items.',
    'Filter queue by operator permission on the server.',
  ],
  review: [
    'Bind reviewer identity from openid instead of trusting client payload.',
    'Validate reviewer availability and current membership on the server.',
    'Prevent duplicate review by the same reviewer.',
    'Use transaction for review decision, approval count, membership updates, and status transition.',
    'Write notification / audit log after review succeeds.',
  ],
  remind: [
    'Bind operator identity from openid instead of trusting client payload.',
    'Compute effective reviewer list on the server.',
    'Rate-limit reminders and write audit log for reminder actions.',
    'Emit reviewer notifications after reminder succeeds.',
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
  submit: async (event) =>
    ok(
      {
        action: 'submit',
        item: null,
        acceptedPayload: {
          classId: event.classId || '',
          relationDesc: event.relationDesc || '',
          materialsText: event.materialsText || '',
          materialsImages: Array.isArray(event.materialsImages) ? event.materialsImages : [],
        },
      },
      TODO_BY_ACTION.submit,
    ),
  list: async (event) =>
    ok(
      {
        action: 'list',
        classId: event.classId || '',
        items: [],
        rules: ['需 2 位有效审核人通过后才可入班'],
      },
      TODO_BY_ACTION.list,
    ),
  review: async (event) =>
    ok(
      {
        action: 'review',
        requestId: event.requestId || '',
        decision: event.decision || 'approve',
        item: null,
      },
      TODO_BY_ACTION.review,
    ),
  remind: async (event) =>
    ok(
      {
        action: 'remind',
        classId: event.classId || '',
        notifiedReviewerIds: [],
        message: 'placeholder reminder',
      },
      TODO_BY_ACTION.remind,
    ),
};

exports.main = async (event = {}) => {
  const action = event.action || 'list';
  const handler = handlers[action];

  if (!handler) {
    return fail('不支持的 joinRequest action', 'BAD_REQUEST', {
      action,
      supportedActions: Object.keys(handlers),
    });
  }

  return handler(event);
};
