import { CLOUD_FUNCTIONS } from '../../config/env';
import { appStore } from '../../stores/app-store';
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

function fallbackMeta(todo: string[]): ApiMeta {
  return makeMeta({
    fallbackToMock: true,
    todo,
  });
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
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.school, {
        action: 'search',
        keyword,
        regionId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.school.search(keyword, regionId)),
        meta: fallbackMeta(['School search is still reading mock data because the school cloud function is unavailable.']),
      };
    },
    async create(payload: SchoolVerifyRequest) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.school, {
        action: 'create',
        ...payload,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.school.create(payload)),
        meta: fallbackMeta(['School create fell back to mock because the school cloud function is unavailable.']),
      };
    },
    async getById(id) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.school, {
        action: 'getById',
        id,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.school.getById(id)),
        meta: fallbackMeta(['School detail is still reading mock data because the school cloud function is unavailable.']),
      };
    },
  },
  classGroup: {
    async listBySchool(schoolId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.classGroup, {
        action: 'list',
        schoolId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.classGroup.listBySchool(schoolId)),
        meta: fallbackMeta(['Class list is still reading mock data because the classGroup cloud function is unavailable.']),
      };
    },
    async getById(id) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.classGroup, {
        action: 'getById',
        id,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.classGroup.getById(id)),
        meta: fallbackMeta(['Class detail is still reading mock data because the classGroup cloud function is unavailable.']),
      };
    },
    async create(payload: ClassGroupCreateRequest) {
      const cloudResult = await callCloudFunction<{ item?: any; duplicates: any[] }>(CLOUD_FUNCTIONS.classGroup, {
        action: 'create',
        ...payload,
      });
      if (cloudResult?.success && cloudResult.data?.item) {
        appStore.setClass(cloudResult.data.item.id);
        appStore.setRole('founder');
      }
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.classGroup.create(payload)),
        meta: fallbackMeta(['Class create fell back to mock because the classGroup cloud function is unavailable.']),
      };
    },
    async activate(classId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.classGroup, {
        action: 'activate',
        classId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.classGroup.activate(classId)),
        meta: fallbackMeta(['Class activate fell back to mock because the classGroup cloud function is unavailable.']),
      };
    },
  },
  founderInvite: {
    async listByClass(classId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.founderInvite, {
        action: 'list',
        classId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.founderInvite.listByClass(classId)),
        meta: fallbackMeta(['Founder invite list is still reading mock data because the founderInvite cloud function is unavailable.']),
      };
    },
    async create(payload) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.founderInvite, {
        action: 'create',
        ...payload,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.founderInvite.create(payload)),
        meta: fallbackMeta(['Founder invite create fell back to mock because the founderInvite cloud function is unavailable.']),
      };
    },
    async accept(inviteId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.founderInvite, {
        action: 'accept',
        inviteId,
      });
      if (cloudResult?.success) {
        appStore.setRole('founder');
      }
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.founderInvite.accept(inviteId)),
        meta: fallbackMeta(['Founder invite accept fell back to mock because the founderInvite cloud function is unavailable.']),
      };
    },
  },
  joinRequest: {
    async listByClass(classId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.joinRequest, {
        action: 'list',
        classId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.joinRequest.listByClass(classId)),
        meta: fallbackMeta(['Join request queue is still reading mock data because the joinRequest cloud function is unavailable.']),
      };
    },
    async submit(payload: JoinRequestSubmitRequest) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.joinRequest, {
        action: 'submit',
        ...payload,
      });
      if (cloudResult?.success) {
        appStore.setRole('applicant');
      }
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.joinRequest.submit(payload)),
        meta: fallbackMeta(['Join request submit fell back to mock because the joinRequest cloud function is unavailable.']),
      };
    },
    async review(requestId: string, decision: ReviewDecision) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.joinRequest, {
        action: 'review',
        requestId,
        decision,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.joinRequest.review(requestId, decision)),
        meta: fallbackMeta(['Join request review fell back to mock because the joinRequest cloud function is unavailable.']),
      };
    },
    async remind(classId: string) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.joinRequest, {
        action: 'remind',
        classId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.joinRequest.remind(classId)),
        meta: fallbackMeta(['Join request reminder fell back to mock because the joinRequest cloud function is unavailable.']),
      };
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
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.notification, {
        action: 'list',
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.notification.list()),
        meta: fallbackMeta(['Notification list is still reading mock data because the notification cloud function is unavailable.']),
      };
    },
  },
  governance: {
    async listAuditLogs(classId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.governance, {
        action: 'listAuditLogs',
        classId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.governance.listAuditLogs(classId)),
        meta: fallbackMeta(['Audit log list is still reading mock data because the governance cloud function is unavailable.']),
      };
    },
    async submitFeedback(payload) {
      return withCloudMeta(await mockAdapter.governance.submitFeedback(payload));
    },
  },
};
