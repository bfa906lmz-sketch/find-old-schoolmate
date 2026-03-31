'use strict';

exports.main = async (event = {}) => {
  const schoolName = event.schoolName || '';
  const verifyStatus = /实验|一中|中学|小学/.test(schoolName) ? 'verified' : 'pending_review';

  return {
    success: true,
    requestId: `mock-${Date.now()}`,
    message: 'school verify placeholder',
    data: {
      verifyStatus,
      regionId: event.regionId || '',
      schoolName,
      todo: 'Connect real AI/network verification and official review queue.',
    },
  };
};
