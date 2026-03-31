import {
  auditLogs,
  classGroups,
  contactRequests,
  crossClassLeads,
  feedbacks,
  founderInvites,
  joinRequests,
  memberships,
  notifications,
  posts,
  regions,
  schools,
  users,
} from '../mock/database';
import {
  AnchorType,
  ClassGroup,
  ContactRequest,
  CrossClassLead,
  FeedbackType,
  FounderInvite,
  JoinRequest,
  NotificationItem,
  OfficialFeedback,
  RegionNode,
  ReviewDecision,
  SchoolTerm,
  User,
} from '../types/domain';
import { appStore } from '../stores/app-store';
import { anchorLabel } from '../utils/format';

function asyncReturn<T>(value: T): Promise<T> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(value), 80);
  });
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}`;
}

export const regionService = {
  listByLevel(level: RegionNode['level'], parentId?: string) {
    return asyncReturn(
      regions.filter((item) => item.level === level && (parentId ? item.parentId === parentId : true)),
    );
  },
  getRegionTrail(regionId: string) {
    const trail: RegionNode[] = [];
    let current = regions.find((item) => item.id === regionId);
    while (current) {
      trail.unshift(current);
      current = current.parentId ? regions.find((item) => item.id === current?.parentId) : undefined;
    }
    return asyncReturn(trail);
  },
};

export const userService = {
  getCurrentUser() {
    const currentUserId = appStore.getState().currentUserId;
    return asyncReturn(users.find((item) => item.id === currentUserId) as User);
  },
  getById(userId: string) {
    return asyncReturn(users.find((item) => item.id === userId) as User);
  },
  listClassMembers(classId: string) {
    const list = memberships
      .filter((membership) => membership.classId === classId && membership.verifiedStatus === 'verified')
      .map((membership) => ({
        membership,
        user: users.find((user) => user.id === membership.userId) as User,
      }));
    return asyncReturn(list);
  },
};

export const schoolService = {
  async search(keyword: string, regionId: string) {
    const normalized = keyword.trim().toLowerCase();
    const result = schools.filter((item) => {
      const inRegion = item.regionId === regionId;
      if (!normalized) {
        return inRegion;
      }
      return (
        inRegion &&
        [item.schoolName, ...item.aliases, ...item.formerNames].some((text) => text.toLowerCase().includes(normalized))
      );
    });
    return asyncReturn(result);
  },
  async create(payload: {
    regionId: string;
    schoolName: string;
    schoolType: SchoolTerm['schoolType'];
    remark: string;
  }) {
    const verifyStatus = /实验|一中|中学|小学/.test(payload.schoolName) ? 'verified' : 'pending_review';
    const item: SchoolTerm = {
      id: makeId('school'),
      aliases: [],
      formerNames: [],
      createdBy: appStore.getState().currentUserId,
      createdAt: new Date().toISOString(),
      verifyStatus,
      ...payload,
    };
    schools.unshift(item);
    return asyncReturn(item);
  },
  getById(id: string) {
    return asyncReturn(schools.find((item) => item.id === id) as SchoolTerm);
  },
};

export const classService = {
  listBySchool(schoolId: string) {
    return asyncReturn(classGroups.filter((item) => item.schoolId === schoolId));
  },
  getById(id: string) {
    return asyncReturn(classGroups.find((item) => item.id === id) as ClassGroup);
  },
  async create(payload: {
    schoolId: string;
    regionId: string;
    anchorType: AnchorType;
    anchorYear: number;
    classNumber: number;
    memoryHintsText: string;
  }) {
    const duplicates = classGroups.filter(
      (item) =>
        item.schoolId === payload.schoolId &&
        item.anchorType === payload.anchorType &&
        item.anchorYear === payload.anchorYear &&
        item.classNumber === payload.classNumber,
    );
    if (duplicates.length) {
      return asyncReturn({ duplicates, item: undefined });
    }
    const item: ClassGroup = {
      id: makeId('class'),
      displayName: anchorLabel(payload.anchorType, payload.anchorYear, payload.classNumber),
      status: 'pending_activation',
      verifiedMemberCount: 1,
      founderIds: [appStore.getState().currentUserId],
      reviewerIds: [appStore.getState().currentUserId],
      createdBy: appStore.getState().currentUserId,
      createdAt: new Date().toISOString(),
      reviewSlaDays: 7,
      memoryHints: payload.memoryHintsText.split('\n').filter(Boolean),
      schoolId: payload.schoolId,
      regionId: payload.regionId,
      anchorType: payload.anchorType,
      anchorYear: payload.anchorYear,
      classNumber: payload.classNumber,
    };
    classGroups.unshift(item);
    appStore.setClass(item.id);
    return asyncReturn({ item, duplicates });
  },
  async activate(classId: string) {
    const target = classGroups.find((item) => item.id === classId);
    if (target) {
      target.status = 'active';
      if (!target.founderIds.includes('u-chenyan')) {
        target.founderIds.push('u-chenyan');
      }
      if (!target.reviewerIds.includes('u-chenyan')) {
        target.reviewerIds.push('u-chenyan');
      }
      target.verifiedMemberCount = Math.max(target.verifiedMemberCount, 2);
    }
    notifications.unshift({
      id: makeId('notification'),
      title: '班级已激活',
      content: `${target?.displayName || '班级'} 已满足双创始人确认，可开放正式入班审核。`,
      category: 'activation',
      createdAt: new Date().toISOString(),
      read: false,
    });
    return asyncReturn(target as ClassGroup);
  },
};

export const joinRequestService = {
  listByClass(classId: string) {
    return asyncReturn(joinRequests.filter((item) => item.classId === classId));
  },
  async submit(payload: { classId: string; relationDesc: string; materialsText: string }) {
    const item: JoinRequest = {
      id: makeId('join'),
      classId: payload.classId,
      applicantId: appStore.getState().currentUserId,
      relationDesc: payload.relationDesc,
      materialsText: payload.materialsText,
      materialsImages: [],
      status: 'pending',
      createdAt: new Date().toISOString(),
      auditTrail: ['已提交，等待 2 位有效审核人处理'],
    };
    joinRequests.unshift(item);
    appStore.setRole('applicant');
    return asyncReturn(item);
  },
  async review(requestId: string, decision: ReviewDecision) {
    const item = joinRequests.find((request) => request.id === requestId);
    if (item) {
      item.status = decision === 'approve' ? 'approved' : 'rejected';
      item.auditTrail.unshift(`审核人于 ${new Date().toISOString()} 执行 ${decision === 'approve' ? '通过' : '驳回'}`);
      auditLogs.unshift({
        id: makeId('audit'),
        classId: item.classId,
        operatorId: appStore.getState().currentUserId,
        actionType: `join_request_${decision}`,
        targetId: requestId,
        detail: decision === 'approve' ? '满足双审核后可自动入班' : '需冷却后重新申请',
        createdAt: new Date().toISOString(),
      });
    }
    return asyncReturn(item as JoinRequest);
  },
};

export const founderInviteService = {
  listByClass(classId: string) {
    return asyncReturn(founderInvites.filter((item) => item.classId === classId));
  },
  async create(payload: { classId: string; inviteeName: string; inviteeNote: string }) {
    const item: FounderInvite = {
      id: makeId('invite'),
      classId: payload.classId,
      inviterId: appStore.getState().currentUserId,
      status: 'pending',
      createdAt: new Date().toISOString(),
      inviteeName: payload.inviteeName,
      inviteeNote: payload.inviteeNote,
    };
    founderInvites.unshift(item);
    return asyncReturn(item);
  },
  async accept(inviteId: string) {
    const item = founderInvites.find((invite) => invite.id === inviteId);
    if (item) {
      item.status = 'accepted';
      await classService.activate(item.classId);
    }
    return asyncReturn(item as FounderInvite);
  },
};

export const messageBoardService = {
  list(classId: string) {
    return asyncReturn(posts.filter((item) => item.classId === classId));
  },
  async create(payload: { classId: string; content: string; type: 'post' | 'announcement' }) {
    posts.unshift({
      id: makeId('post'),
      classId: payload.classId,
      authorId: appStore.getState().currentUserId,
      content: payload.content,
      type: payload.type,
      status: 'visible',
      createdAt: new Date().toISOString(),
      replyCount: 0,
    });
    return asyncReturn(true);
  },
};

export const contactService = {
  list() {
    return asyncReturn(contactRequests);
  },
  async submit(payload: { toUserId: string; sourceClassId: string; relationDesc: string; requestType: ContactRequest['requestType'] }) {
    const item: ContactRequest = {
      id: makeId('contact'),
      fromUserId: appStore.getState().currentUserId,
      toUserId: payload.toUserId,
      sourceClassId: payload.sourceClassId,
      relationDesc: payload.relationDesc,
      requestType: payload.requestType,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    contactRequests.unshift(item);
    return asyncReturn(item);
  },
};

export const crossClassService = {
  search(keyword: string, schoolId: string) {
    const normalized = keyword.trim();
    const result = crossClassLeads.filter(
      (item) =>
        item.schoolId === schoolId &&
        item.acceptsCrossClass &&
        (!normalized || item.classHint.includes(normalized) || item.maskedName.includes(normalized)),
    );
    return asyncReturn(result);
  },
  listReachable() {
    return asyncReturn(crossClassLeads.filter((item) => item.acceptsCrossClass));
  },
};

export const notificationService = {
  list() {
    return asyncReturn(notifications);
  },
};

export const governanceService = {
  listAuditLogs(classId: string) {
    return asyncReturn(auditLogs.filter((item) => item.classId === classId));
  },
  async submitFeedback(payload: { targetId: string; feedbackType: FeedbackType; content: string }) {
    const item: OfficialFeedback = {
      id: makeId('feedback'),
      targetId: payload.targetId,
      feedbackType: payload.feedbackType,
      reporterId: appStore.getState().currentUserId,
      content: payload.content,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    feedbacks.unshift(item);
    return asyncReturn(item);
  },
};
