import { JoinRequestSubmitRequest } from '../types/api';
import { ReviewDecision } from '../types/domain';
import { runServiceCall } from './shared';

export const joinRequestService = {
  listByClass(classId: string) {
    return runServiceCall((adapter) => adapter.joinRequest.listByClass(classId));
  },
  submit(payload: JoinRequestSubmitRequest) {
    return runServiceCall((adapter) => adapter.joinRequest.submit(payload));
  },
  review(requestId: string, decision: ReviewDecision) {
    return runServiceCall((adapter) => adapter.joinRequest.review(requestId, decision));
  },
  remind(classId: string) {
    return runServiceCall((adapter) => adapter.joinRequest.remind(classId));
  },
};
