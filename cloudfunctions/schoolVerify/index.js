'use strict';

const FUNCTION_NAME = 'schoolVerify';

const TODO = [
  'Preserve this compatibility shim while frontend still points to schoolVerify.',
  'Move real verification / create logic into the domain-oriented school cloud function.',
  'Bind operator identity from openid instead of trusting client payload.',
  'Write audit log and moderation task when verification confidence is low.',
];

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

exports.main = async (event = {}) => {
  const schoolName = (event.schoolName || '').trim();
  const verifyStatus = /实验|一中|中学|小学/.test(schoolName) ? 'verified' : 'pending_review';

  return ok(
    {
      action: 'verify',
      regionId: event.regionId || '',
      schoolName,
      schoolType: event.schoolType || 'other',
      verifyStatus,
      normalizedAliases: [],
      compatTarget: 'schoolVerify',
    },
    TODO,
  );
};
