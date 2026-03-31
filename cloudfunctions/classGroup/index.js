'use strict';

exports.main = async (event = {}) => {
  const action = event.action || 'list';

  return {
    success: true,
    requestId: `mock-${Date.now()}`,
    message: 'class group placeholder',
    data: {
      action,
      supportedActions: ['checkDuplicate', 'create', 'activate'],
      payload: event,
      todo: 'Move duplicate interception, activation transaction and membership creation to server side.',
    },
  };
};
