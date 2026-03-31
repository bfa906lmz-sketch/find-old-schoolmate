import { GovernanceFeedbackRequest } from '../types/api';
import { runServiceCall } from './shared';

export const governanceService = {
  listAuditLogs(classId: string) {
    return runServiceCall((adapter) => adapter.governance.listAuditLogs(classId));
  },
  submitFeedback(payload: GovernanceFeedbackRequest) {
    return runServiceCall((adapter) => adapter.governance.submitFeedback(payload));
  },
};
