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
    if (isFunctionNotFoundError(error)) {
      return undefined;
    }
    return {
      success: false,
      data: null as unknown as T,
      error: {
        code: 'CLOUD_FUNCTION_ERROR',
        message: error instanceof Error ? error.message : String(error),
      },
      meta: makeMeta({
        fallbackToMock: false,
        todo: [`Check cloud function ${name} logs and database permissions.`],
      }),
    };
  }
}

function fallbackMeta(todo: string[]): ApiMeta {
  return makeMeta({
    fallbackToMock: true,
    todo,
  });
}

function isFunctionNotFoundError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error || '');
  return message.includes('FunctionName parameter could not be found') || message.includes('FUNCTION_NOT_FOUND');
}

function cloudUnavailableResult<T>(message: string, todo: string[] = []): ApiResult<T> {
  return {
    success: false,
    data: null as unknown as T,
    error: {
      code: 'CLOUD_UNAVAILABLE',
      message,
    },
    meta: makeMeta({
      fallbackToMock: false,
      todo,
    }),
  };
}

export const cloudAdapter: ServiceAdapter = {
  source: 'cloud',
  auth: {
    async getSession() {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.auth, {
        action: 'getSession',
      });
      if (cloudResult?.success) {
        appStore.setAuthSession(cloudResult.data);
        return cloudResult;
      }
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the auth cloud function for session bootstrap.', [
        'Deploy cloudfunctions/auth before running P0-1 auth flow in cloud mode.',
      ]);
    },
    async initializeProfile(payload) {
      const cloudResult = await callCloudFunction<{ user: any; session: any }>(CLOUD_FUNCTIONS.auth, {
        action: 'initializeProfile',
        ...(payload || {}),
      });
      if (cloudResult?.success) {
        appStore.setCurrentUser(cloudResult.data.user.id);
        appStore.setAuthSession(cloudResult.data.session);
        return cloudResult;
      }
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the auth cloud function to initialize profile.', [
        'Deploy cloudfunctions/auth and rerun initializeProfile in cloud mode.',
      ]);
    },
    async loginWithWechat() {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.auth, {
        action: 'loginWithWechat',
      });
      if (cloudResult?.success) {
        appStore.setAuthSession(cloudResult.data);
        return cloudResult;
      }
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the auth cloud function to complete WeChat login.', [
        'Deploy cloudfunctions/auth before using loginWithWechat in cloud mode.',
      ]);
    },
    async bindPhoneNumber(phoneNumber) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.auth, {
        action: 'bindPhoneNumber',
        phoneNumber,
      });
      if (cloudResult?.success) {
        appStore.setAuthSession(cloudResult.data);
        return cloudResult;
      }
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the auth cloud function to bind phone number.', [
        'Deploy cloudfunctions/auth before using bindPhoneNumber in cloud mode.',
      ]);
    },
    async getCurrentIdentity() {
      const state = appStore.getState();
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.auth, {
        action: 'getCurrentIdentity',
        actingRole: state.actingRole,
        selectedClassId: state.selectedClassId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the auth cloud function to resolve current identity.', [
        'Deploy cloudfunctions/auth before using getCurrentIdentity in cloud mode.',
      ]);
    },
    async updatePrivacySettings(partial) {
      const state = appStore.getState();
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.auth, {
        action: 'updatePrivacySettings',
        partial,
        selectedClassId: state.selectedClassId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the auth cloud function to update privacy settings.', [
        'Deploy cloudfunctions/auth before using updatePrivacySettings in cloud mode.',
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
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.user, {
        action: 'getCurrentUser',
      });
      if (cloudResult?.success) {
        appStore.setCurrentUser(cloudResult.data.id);
        return cloudResult;
      }
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the user cloud function to load the current user.', [
        'Deploy cloudfunctions/user before reading current user in cloud mode.',
      ]);
    },
    async getById(userId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.user, {
        action: 'getById',
        userId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.user.getById(userId)),
        meta: fallbackMeta(['User detail is still reading mock data because the user cloud function is unavailable.']),
      };
    },
    async listClassMembers(classId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.user, {
        action: 'listClassMembers',
        classId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.user.listClassMembers(classId)),
        meta: fallbackMeta(['Class member list is still reading mock data because the user cloud function is unavailable.']),
      };
    },
    async listMockUsers() {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.user, {
        action: 'listMockUsers',
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.user.listMockUsers()),
        meta: fallbackMeta(['User switcher list is still reading mock data because the user cloud function is unavailable.']),
      };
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
      const cloudResult = await callCloudFunction<any>(CLOUD_FUNCTIONS.classGroup, {
        action: 'create',
        ...payload,
      });
      if (cloudResult?.success) {
        const classId = cloudResult.data?.item?.id || cloudResult.data?.id;
        if (classId) {
          appStore.setClass(classId);
        }
        appStore.setRole('founder');
        return cloudResult;
      }
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the classGroup cloud function to create classes.', [
        'Deploy cloudfunctions/classGroup before creating classes in cloud mode.',
      ]);
    },
    async activate(classId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.classGroup, {
        action: 'activate',
        classId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the classGroup cloud function to activate classes.', [
        'Deploy cloudfunctions/classGroup before activating classes in cloud mode.',
      ]);
    },
    async promoteReviewer(classId, userId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.classGroup, {
        action: 'promoteReviewer',
        classId,
        userId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.classGroup.promoteReviewer(classId, userId)),
        meta: fallbackMeta(['Reviewer backfill fell back to mock because the classGroup cloud function is unavailable.']),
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
      return cloudUnavailableResult('Cloud mode requires the founderInvite cloud function to create founder invites.', [
        'Deploy cloudfunctions/founderInvite before sending founder invites in cloud mode.',
      ]);
    },
    async accept(inviteId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.founderInvite, {
        action: 'accept',
        inviteId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the founderInvite cloud function to accept founder invites.', [
        'Deploy cloudfunctions/founderInvite before accepting founder invites in cloud mode.',
      ]);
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
        return cloudResult;
      }
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the joinRequest cloud function to submit join requests.', [
        'Deploy cloudfunctions/joinRequest before submitting join requests in cloud mode.',
      ]);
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
      return cloudUnavailableResult('Cloud mode requires the joinRequest cloud function to review join requests.', [
        'Deploy cloudfunctions/joinRequest before reviewing join requests in cloud mode.',
      ]);
    },
    async remind(classId: string) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.joinRequest, {
        action: 'remind',
        classId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the joinRequest cloud function to send review reminders.', [
        'Deploy cloudfunctions/joinRequest before reminding reviewers in cloud mode.',
      ]);
    },
  },
  messageBoard: {
    async list(classId) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.messageBoard, {
        action: 'list',
        classId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.messageBoard.list(classId)),
        meta: fallbackMeta(['Message board list fell back to mock because the messageBoard cloud function is unavailable.']),
      };
    },
    async create(payload) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.messageBoard, {
        action: 'create',
        ...payload,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.messageBoard.create(payload)),
        meta: fallbackMeta(['Message board create fell back to mock because the messageBoard cloud function is unavailable.']),
      };
    },
    async remove(postId: string) {
      const cloudResult = await callCloudFunction<boolean>(CLOUD_FUNCTIONS.messageBoard, {
        action: 'remove',
        postId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.messageBoard.remove(postId)),
        meta: fallbackMeta(['Message board remove fell back to mock because the messageBoard cloud function is unavailable.']),
      };
    },
  },
  crossClass: {
    async search(keyword, schoolId) {
      const state = appStore.getState();
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.crossClassSearch, {
        action: 'search',
        keyword,
        schoolId,
        sourceClassId: state.selectedClassId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.crossClass.search(keyword, schoolId)),
        meta: fallbackMeta(['Cross-class search fell back to mock because the crossClassSearch cloud function is unavailable.']),
      };
    },
    async listReachable() {
      const state = appStore.getState();
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.crossClassSearch, {
        action: 'listReachable',
        schoolId: state.selectedSchoolId,
        sourceClassId: state.selectedClassId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.crossClass.listReachable()),
        meta: fallbackMeta(['Reachable alumni list fell back to mock because the crossClassSearch cloud function is unavailable.']),
      };
    },
  },
  contact: {
    async list() {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.crossClassSearch, {
        action: 'listContacts',
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.contact.list()),
        meta: fallbackMeta(['Contact request list fell back to mock because the crossClassSearch cloud function is unavailable.']),
      };
    },
    async submit(payload) {
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.crossClassSearch, {
        action: 'submitContactRequest',
        ...payload,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return {
        ...(await mockAdapter.contact.submit(payload)),
        meta: fallbackMeta(['Contact request submit fell back to mock because the crossClassSearch cloud function is unavailable.']),
      };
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
      return cloudUnavailableResult('Cloud mode requires the notification cloud function to list notifications.', [
        'Deploy cloudfunctions/notification before opening the notification list in cloud mode.',
      ]);
    },
    async markRead(notificationId: string) {
      const cloudResult = await callCloudFunction<{ id: string; read: boolean }>(CLOUD_FUNCTIONS.notification, {
        action: 'markRead',
        notificationId,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the notification cloud function to mark notifications as read.', [
        'Deploy cloudfunctions/notification before using markRead in cloud mode.',
      ]);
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
      const cloudResult = await callCloudFunction(CLOUD_FUNCTIONS.governance, {
        action: 'submitFeedback',
        ...payload,
      });
      if (cloudResult) {
        return cloudResult;
      }
      return cloudUnavailableResult('Cloud mode requires the governance cloud function to submit feedback.', [
        'Deploy cloudfunctions/governance before submitting governance feedback in cloud mode.',
      ]);
    },
  },
};
