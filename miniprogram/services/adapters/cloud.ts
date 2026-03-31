import { CLOUD_FUNCTIONS } from '../../config/env';
import { ApiMeta, ApiResult, ClassGroupCreateRequest, JoinRequestSubmitRequest, SchoolVerifyRequest } from '../../types/api';
import { ReviewDecision } from '../../types/domain';
import { ServiceAdapter } from './base';
import { mockAdapter } from './mock';

function makeMeta(partial: Partial<ApiMeta> = {}): ApiMeta {
  return {
    requestId: `cloud-${Date.now()}`,
    source: 'cloud',
    ...partial,
  };
}

function withCloudMeta<T>(result: ApiResult<T>, fallbackToMock = true, todo: string[] = []): ApiResult<T> {
  return {
    ...result,
    meta: makeMeta({
      fallbackToMock,
      todo,
    }),
  };
}

async function callCloudFunction<T>(name: string, data: Record<string, unknown>): Promise<ApiResult<T> | undefined> {
  if (typeof wx === 'undefined' || !wx.cloud || !wx.cloud.callFunction) {
    return undefined;
  }
  try {
    const response = await wx.cloud.callFunction({
      name,
      data,
    });
    return (response.result || response) as ApiResult<T>;
  } catch (error) {
    console.warn(`cloud function ${name} failed`, error);
    return undefined;
  }
}

export const cloudAdapter: ServiceAdapter = {
  source: 'cloud',
  auth: {
    async getSession() {
      return withCloudMeta(await mockAdapter.auth.getSession());
    },
    async initializeProfile() {
      return withCloudMeta(await mockAdapter.auth.initializeProfile());
    },
    async loginWithWechat() {
      return withCloudMeta(await mockAdapter.auth.loginWithWechat(), true, [
        'Replace mock session mutation with wx.login + cloud auth handshake.',
      ]);
    },
    async bindPhoneNumber() {
      return withCloudMeta(await mockAdapter.auth.bindPhoneNumber(), true, [
        'Replace placeholder bind with encrypted phoneNumber decryption on cloud.',
      ]);
    },
    async getCurrentIdentity() {
      return withCloudMeta(await mockAdapter.auth.getCurrentIdentity());
    },
    async updatePrivacySettings(partial) {
      return withCloudMeta(await mockAdapter.auth.updatePrivacySettings(partial), true, [
        'Persist privacy settings into cloud database and audit config changes.',
      ]);
    },
  },
  region: {
    async listByLevel(level, parentId) {
      return withCloudMeta(await mockAdapter.region.listByLevel(level, parentId));
    },
    async getRegionTrail(regionId) {
      return withCloudMeta(await mockAdapter.region.getRegionTrail(regionId));
    },
  },
  user: {
    async getCurrentUser() {
      return withCloudMeta(await mockAdapter.user.getCurrentUser());
    },
    async getById(userId) {
      return withCloudMeta(await mockAdapter.user.getById(userId));
    },
    async listClassMembers(classId) {
      return withCloudMeta(await mockAdapter.user.listClassMembers(classId));
    },
  },
  school: {
    async search(keyword, regionId) {
      return withCloudMeta(await mockAdapter.school.search(keyword, regionId));
    },
    async create(payload: SchoolVerifyRequest) {
      await callCloudFunction(CLOUD_FUNCTIONS.schoolVerify, payload);
      return withCloudMeta(await mockAdapter.school.create(payload), false, [
        'Current cloud mode still writes school drafts into local mock cache until cloud DB is wired.',
      ]);
    },
    async getById(id) {
      return withCloudMeta(await mockAdapter.school.getById(id));
    },
  },
  classGroup: {
    async listBySchool(schoolId) {
      return withCloudMeta(await mockAdapter.classGroup.listBySchool(schoolId));
    },
    async getById(id) {
      return withCloudMeta(await mockAdapter.classGroup.getById(id));
    },
    async create(payload: ClassGroupCreateRequest) {
      await callCloudFunction(CLOUD_FUNCTIONS.classGroup, {
        action: 'create',
        ...payload,
      });
      return withCloudMeta(await mockAdapter.classGroup.create(payload), false, [
        'Current cloud mode still caches created classes locally until cloud DB is ready.',
      ]);
    },
    async activate(classId) {
      await callCloudFunction(CLOUD_FUNCTIONS.classGroup, {
        action: 'activate',
        classId,
      });
      return withCloudMeta(await mockAdapter.classGroup.activate(classId), false, [
        'Activation transaction still runs locally in mock cache for stage 2.',
      ]);
    },
  },
  founderInvite: {
    async listByClass(classId) {
      return withCloudMeta(await mockAdapter.founderInvite.listByClass(classId));
    },
    async create(payload) {
      return withCloudMeta(await mockAdapter.founderInvite.create(payload));
    },
    async accept(inviteId) {
      return withCloudMeta(await mockAdapter.founderInvite.accept(inviteId));
    },
  },
  joinRequest: {
    async listByClass(classId) {
      await callCloudFunction(CLOUD_FUNCTIONS.joinRequest, {
        action: 'list',
        classId,
      });
      return withCloudMeta(await mockAdapter.joinRequest.listByClass(classId), false, [
        'Queue still reads local mock cache until cloud DB query is connected.',
      ]);
    },
    async submit(payload: JoinRequestSubmitRequest) {
      await callCloudFunction(CLOUD_FUNCTIONS.joinRequest, {
        action: 'submit',
        ...payload,
      });
      return withCloudMeta(await mockAdapter.joinRequest.submit(payload), false, [
        'Submit currently mirrors to local cache after cloud function placeholder.',
      ]);
    },
    async review(requestId: string, decision: ReviewDecision) {
      await callCloudFunction(CLOUD_FUNCTIONS.joinRequest, {
        action: 'review',
        requestId,
        decision,
      });
      return withCloudMeta(await mockAdapter.joinRequest.review(requestId, decision), false, [
        'Dual-review state still persists locally after cloud placeholder call.',
      ]);
    },
  },
  messageBoard: {
    async list(classId) {
      return withCloudMeta(await mockAdapter.messageBoard.list(classId));
    },
    async create(payload) {
      return withCloudMeta(await mockAdapter.messageBoard.create(payload));
    },
  },
  crossClass: {
    async search(keyword, schoolId) {
      await callCloudFunction(CLOUD_FUNCTIONS.crossClassSearch, {
        action: 'search',
        keyword,
        schoolId,
      });
      return withCloudMeta(await mockAdapter.crossClass.search(keyword, schoolId), false, [
        'Search result cards still come from local mock cache after cloud placeholder.',
      ]);
    },
    async listReachable() {
      return withCloudMeta(await mockAdapter.crossClass.listReachable());
    },
  },
  contact: {
    async list() {
      return withCloudMeta(await mockAdapter.contact.list());
    },
    async submit(payload) {
      await callCloudFunction(CLOUD_FUNCTIONS.crossClassSearch, {
        action: 'submitContactRequest',
        ...payload,
      });
      return withCloudMeta(await mockAdapter.contact.submit(payload), false, [
        'Contact request currently lands in local mock queue after cloud placeholder.',
      ]);
    },
  },
  notification: {
    async list() {
      return withCloudMeta(await mockAdapter.notification.list());
    },
  },
  governance: {
    async listAuditLogs(classId) {
      return withCloudMeta(await mockAdapter.governance.listAuditLogs(classId));
    },
    async submitFeedback(payload) {
      return withCloudMeta(await mockAdapter.governance.submitFeedback(payload));
    },
  },
};
