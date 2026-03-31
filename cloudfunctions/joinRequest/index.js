'use strict';

exports.main = async (event = {}) => {
  const action = event.action || 'list';

  return {
    success: true,
    requestId: `mock-${Date.now()}`,
    message: 'join request placeholder',
    data: {
      action,
      supportedActions: ['submit', 'list', 'review'],
      payload: event,
      todo: 'Enforce valid reviewer rules, dual approval and cooldown on the server.',
    },
  };
};
