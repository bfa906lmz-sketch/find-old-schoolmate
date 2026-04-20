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
} from '../../mock/database';
import { appStore } from '../../stores/app-store';
import {
  AuditLog,
  AuthSession,
  ClassGroup,
  ContactRequest,
  FounderInvite,
  JoinRequest,
  Membership,
  NotificationItem,
  PrivacySettings,
  RegionNode,
  ReviewDecision,
  SchoolTerm,
  User,
} from '../../types/domain';
import {
  ApiMeta,
  ApiResult,
  ClassGroupCreateRequest,
  ContactSubmitRequest,
  GovernanceFeedbackRequest,
  JoinRequestQueueResponse,
  JoinRequestSubmitRequest,
  SchoolVerifyRequest,
} from '../../types/api';
import { canReviewRequests } from '../../guards/access';
import { selectCurrentIdentity } from '../../selectors/auth';
import { anchorLabel } from '../../utils/format';
import { maskName, scopeLabel } from '../../utils/privacy';
import { ServiceAdapter } from './base';

const CONTACT_DUPLICATE_COOLDOWN_HOURS = 72;
const CONTACT_RATE_LIMIT_WINDOW_MINUTES = 10;
const CONTACT_RATE_LIMIT_MAX_IN_WINDOW = 3;
const CONTACT_DAILY_LIMIT = 10;
const CROSS_CLASS_NEARBY_YEAR_DELTA = 2;

function asyncResult<T>(factory: () => ApiResult<T>): Promise<ApiResult<T>> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(factory()), 80);
  });
}

function makeMeta(partial: Partial<ApiMeta> = {}): ApiMeta {
  return {
    requestId: `mock-${Date.now()}`,
    source: 'mock',
    ...partial,
  };
}

function ok<T>(data: T, meta?: Partial<ApiMeta>): ApiResult<T> {
  return {
    success: true,
    data,
    meta: makeMeta(meta),
  };
}

function fail<T>(message: string, code = 'BAD_REQUEST', data: T): ApiResult<T> {
  return {
    success: false,
    data,
    error: {
      code,
      message,
    },
    meta: makeMeta(),
  };
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}`;
}

function getCurrentUserRecord(): User | undefined {
  const { currentUserId } = appStore.getState();
  return users.find((item) => item.id === currentUserId);
}

function buildSession(user?: User): AuthSession {
  if (!user) {
    return {
      loginStatus: 'anonymous',
      profileStatus: 'missing',
      wechatBound: false,
      phoneBound: false,
      initialized: false,
      lastLoginAt: '',
    };
  }
  return {
    loginStatus: !user.wechatBound
      ? 'anonymous'
      : !user.phoneBound
        ? 'wechat_logged_in'
        : !user.profileInitialized
          ? 'phone_bound'
          : 'profile_ready',
    profileStatus: user.profileInitialized ? 'ready' : 'initializing',
    wechatBound: user.wechatBound,
    phoneBound: user.phoneBound,
    initialized: user.profileInitialized,
    lastLoginAt: user.lastActiveAt,
  };
}

function syncSession(user?: User): AuthSession {
  const session = buildSession(user);
  appStore.setAuthSession(session);
  return session;
}

function ensureCurrentUser(): User {
  const existing = getCurrentUserRecord();
  if (existing) {
    return existing;
  }
  const created: User = {
    id: appStore.getState().currentUserId,
    realName: '微信用户',
    nickname: '新用户',
    avatar: 'https://dummyimage.com/100x100/d9c5b2/5f4633&text=%E6%96%B0',
    wechatBound: false,
    phoneBound: false,
    profileInitialized: false,
    intro: '待初始化档案',
    lastActiveAt: new Date().toISOString(),
    classIds: [],
    privacy: {
      showAvatar: true,
      showContact: false,
      crossClassScope: 'closed',
      reviewerAvailable: false,
    },
  };
  users.unshift(created);
  return created;
}

function ensureUserInClass(userId: string, classId: string) {
  const user = users.find((item) => item.id === userId);
  if (user && !user.classIds.includes(classId)) {
    user.classIds.push(classId);
  }
}

function ensureMembership(userId: string, classId: string, role: Membership['role']) {
  const existing = memberships.find((item) => item.userId === userId && item.classId === classId);
  if (existing) {
    existing.role = role;
    existing.verifiedStatus = 'verified';
    return existing;
  }
  const created: Membership = {
    id: makeId('membership'),
    userId,
    classId,
    role,
    verifiedStatus: 'verified',
    joinedAt: new Date().toISOString(),
  };
  memberships.unshift(created);
  ensureUserInClass(userId, classId);
  return created;
}

function pushNotification(item: Omit<NotificationItem, 'id' | 'createdAt'>) {
  notifications.unshift({
    id: makeId('notification'),
    createdAt: new Date().toISOString(),
    ...item,
  });
}

function getActiveVerifiedMembershipsByUser(userId: string): Membership[] {
  return memberships.filter((item) => {
    if (item.userId !== userId || item.verifiedStatus !== 'verified') {
      return false;
    }
    const classGroup = getClassGroupById(item.classId);
    return !!classGroup && classGroup.status === 'active';
  });
}

function syncCrossClassLeadForUser(user: User) {
  const classGroup = getUserPrimaryClass(user);
  const leadIndex = crossClassLeads.findIndex((item) => item.targetUserId === user.id);
  if (!classGroup) {
    if (leadIndex >= 0) {
      crossClassLeads.splice(leadIndex, 1);
    }
    return;
  }
  const lead = leadIndex >= 0 ? crossClassLeads[leadIndex] : undefined;
  const acceptsCrossClass = user.privacy.showContact && user.privacy.crossClassScope !== 'closed';
  const nextTags = getCrossClassLeadTags({ user, classGroup });
  if (lead) {
    lead.schoolId = classGroup.schoolId;
    lead.regionId = classGroup.regionId;
    lead.classHint = classGroup.displayName;
    lead.maskedName = maskName(user.realName);
    lead.acceptsCrossClass = acceptsCrossClass;
    lead.tags = nextTags;
    return;
  }
  crossClassLeads.unshift({
    id: makeId('lead'),
    targetUserId: user.id,
    schoolId: classGroup.schoolId,
    regionId: classGroup.regionId,
    classHint: classGroup.displayName,
    maskedName: maskName(user.realName),
    acceptsCrossClass,
    tags: nextTags,
  });
}

function activateClassInternal(classId: string): ClassGroup | undefined {
  const target = classGroups.find((item) => item.id === classId);
  if (!target) {
    return undefined;
  }
  const founderIds = Array.from(new Set(target.founderIds));
  founderIds.forEach((founderId) => {
    if (!target.reviewerIds.includes(founderId)) {
      target.reviewerIds.push(founderId);
    }
    ensureMembership(founderId, classId, founderId === target.createdBy ? 'founder' : 'reviewer');
  });
  target.status = 'active';
  target.verifiedMemberCount = Math.max(target.verifiedMemberCount, founderIds.length, 2);
  pushNotification({
    title: '班级已激活',
    content: `${target.displayName} 已由首创始人正式激活，可开放入班审核。`,
    category: 'activation',
    classId,
    action: 'open_class_pending',
    read: false,
  });
  return target;
}

function getSchoolVerifyStatus(schoolName: string): SchoolTerm['verifyStatus'] {
  return /实验|一中|中学|小学/.test(schoolName) ? 'verified' : 'pending_review';
}

function collectRegionScopeIds(regionId: string): Set<string> {
  const ids = new Set<string>();
  if (!regionId) {
    return ids;
  }

  const queue = [regionId];
  while (queue.length) {
    const currentId = queue.shift() as string;
    if (ids.has(currentId)) {
      continue;
    }
    ids.add(currentId);
    regions
      .filter((item) => item.parentId === currentId)
      .forEach((item) => queue.push(item.id));
  }

  return ids;
}

function getClassGroupById(classId?: string): ClassGroup | undefined {
  if (!classId) {
    return undefined;
  }
  return classGroups.find((item) => item.id === classId);
}

function getUserPrimaryClass(user?: User): ClassGroup | undefined {
  if (!user) {
    return undefined;
  }
  const activeMembership = getActiveVerifiedMembershipsByUser(user.id)[0];
  return activeMembership ? getClassGroupById(activeMembership.classId) : undefined;
}

function parseTime(value: string): number {
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function isWithinHours(value: string, hours: number): boolean {
  const timestamp = parseTime(value);
  if (!timestamp) {
    return false;
  }
  return Date.now() - timestamp < hours * 60 * 60 * 1000;
}

function isWithinMinutes(value: string, minutes: number): boolean {
  const timestamp = parseTime(value);
  if (!timestamp) {
    return false;
  }
  return Date.now() - timestamp < minutes * 60 * 1000;
}

function canReachByScope(params: {
  requester: User;
  target: User;
  sourceClass?: ClassGroup;
  targetClass?: ClassGroup;
}): boolean {
  const { requester, target, sourceClass, targetClass } = params;
  if (!requester.profileInitialized || !target.profileInitialized || !sourceClass || !targetClass) {
    return false;
  }
  if (!target.privacy.showContact || target.privacy.crossClassScope === 'closed') {
    return false;
  }

  switch (target.privacy.crossClassScope) {
    case 'same_school':
      return sourceClass.schoolId === targetClass.schoolId;
    case 'same_region':
      return sourceClass.regionId === targetClass.regionId;
    case 'nearby_years':
      return (
        sourceClass.schoolId === targetClass.schoolId &&
        Math.abs(sourceClass.anchorYear - targetClass.anchorYear) <= CROSS_CLASS_NEARBY_YEAR_DELTA
      );
    case 'all_verified':
      return true;
    default:
      return false;
  }
}

function getContactCooldownRecord(fromUserId: string, toUserId: string): ContactRequest | undefined {
  return contactRequests.find(
    (item) =>
      item.fromUserId === fromUserId &&
      item.toUserId === toUserId &&
      item.status !== 'approved' &&
      isWithinHours(item.createdAt, CONTACT_DUPLICATE_COOLDOWN_HOURS),
  );
}

function getRecentContactRequests(fromUserId: string): ContactRequest[] {
  return contactRequests.filter((item) => item.fromUserId === fromUserId);
}

function getCrossClassLeadTags(params: { user: User; classGroup?: ClassGroup }): string[] {
  const { user, classGroup } = params;
  if (!user.privacy.showContact || user.privacy.crossClassScope === 'closed') {
    return ['当前关闭跨班申请'];
  }
  return [classGroup ? classGroup.displayName : '班级待补全', scopeLabel(user.privacy.crossClassScope), '可接收联系申请'];
}

export const mockAdapter: ServiceAdapter = {
  source: 'mock',
  auth: {
    getSession() {
      return asyncResult(() => ok(syncSession(getCurrentUserRecord())));
    },
    initializeProfile(payload) {
      return asyncResult(() => {
        const user = ensureCurrentUser();
        if (!user.phoneBound) {
          return fail('请先完成手机号绑定，再初始化档案', 'BAD_REQUEST', undefined);
        }
        user.profileInitialized = true;
        user.lastActiveAt = new Date().toISOString();
        user.nickname = String(payload?.nickname || '').trim() || user.nickname || '微信用户';
        user.realName = String(payload?.realName || '').trim() || user.realName || '待完善姓名';
        user.intro = String(payload?.intro || '').trim() || user.intro || '档案已初始化，待补充更多线索。';
        user.avatar = String(payload?.avatar || '').trim() || user.avatar;
        const session = syncSession(user);
        return ok({ user, session });
      });
    },
    loginWithWechat() {
      return asyncResult(() => {
        const user = ensureCurrentUser();
        user.wechatBound = true;
        user.lastActiveAt = new Date().toISOString();
        const session = syncSession(user);
        pushNotification({
          title: '微信登录占位已执行',
          content: '当前仅完成前端状态切换，openid 绑定和风控仍需下沉到云端。',
          category: 'system',
          read: false,
        });
        return ok(session, {
          todo: ['Connect wx.login, code2Session and openid binding.'],
        });
      });
    },
    bindPhoneNumber(phoneNumber?: string) {
      return asyncResult(() => {
        const user = ensureCurrentUser();
        user.phoneBound = true;
        user.lastActiveAt = new Date().toISOString();
        const session = syncSession(user);
        pushNotification({
          title: '手机号绑定占位已执行',
          content: phoneNumber
            ? `当前仅变更本地状态，已收到手机号尾号 ${phoneNumber.slice(-4)} 的占位绑定请求。`
            : '当前仅变更本地状态，真实手机号授权与脱敏存储待接云开发。',
          category: 'system',
          read: false,
        });
        return ok(session, {
          todo: ['Connect getPhoneNumber, encryptedData decryption and masked storage.'],
        });
      });
    },
    getCurrentIdentity() {
      return asyncResult(() => {
        const state = appStore.getState();
        const user = ensureCurrentUser();
        const classGroup = classGroups.find((item) => item.id === state.selectedClassId);
        return ok(
          selectCurrentIdentity({
            state,
            user,
            classGroup,
            memberships,
          }),
        );
      });
    },
    updatePrivacySettings(partial: Partial<PrivacySettings>) {
      return asyncResult(() => {
        const user = ensureCurrentUser();
        user.privacy = { ...user.privacy, ...partial };
        syncCrossClassLeadForUser(user);
        return ok(user);
      });
    },
  },
  region: {
    listByLevel(level, parentId) {
      return asyncResult(() =>
        ok(regions.filter((item) => item.level === level && (parentId ? item.parentId === parentId : true))),
      );
    },
    getRegionTrail(regionId) {
      return asyncResult(() => {
        const trail: RegionNode[] = [];
        let current = regions.find((item) => item.id === regionId);
        while (current) {
          trail.unshift(current);
          current = current.parentId ? regions.find((item) => item.id === current?.parentId) : undefined;
        }
        return ok(trail);
      });
    },
  },
  user: {
    getCurrentUser() {
      return asyncResult(() => {
        const user = ensureCurrentUser();
        syncSession(user);
        return ok(user);
      });
    },
    getById(userId) {
      return asyncResult(() => ok(users.find((item) => item.id === userId)));
    },
    listMockUsers() {
      return asyncResult(() => ok(users));
    },
    listClassMembers(classId) {
      return asyncResult(() => {
        const state = appStore.getState();
        const currentUser = ensureCurrentUser();
        const classGroup = getClassGroupById(classId);
        const identity = selectCurrentIdentity({
          state,
          user: currentUser,
          classGroup,
          memberships,
        });
        if (!identity.isClassMember) {
          return fail('仅本班已认证成员可查看成员列表', 'FORBIDDEN', []);
        }
        return ok(
          memberships
            .filter((membership) => membership.classId === classId && membership.verifiedStatus === 'verified')
            .map((membership) => ({
              membership,
              user: users.find((user) => user.id === membership.userId) as User,
            })),
        );
      });
    },
  },
  school: {
    search(keyword, regionId) {
      return asyncResult(() => {
        const regionScopeIds = collectRegionScopeIds(regionId);
        if (!regionScopeIds.size) {
          return ok([]);
        }
        const normalized = keyword.trim().toLowerCase();
        const result = schools.filter((item) => {
          const inRegion = regionScopeIds.has(item.regionId);
          if (!normalized) {
            return inRegion;
          }
          return (
            inRegion &&
            [item.schoolName, ...item.aliases, ...item.formerNames].some((text) => text.toLowerCase().includes(normalized))
          );
        });
        return ok(result);
      });
    },
    create(payload: SchoolVerifyRequest) {
      return asyncResult(() => {
        const normalizedName = payload.schoolName.trim().toLowerCase().replace(/\s+/g, '');
        const duplicate = schools.find(
          (item) => item.regionId === payload.regionId && item.schoolName.trim().toLowerCase().replace(/\s+/g, '') === normalizedName,
        );
        if (duplicate) {
          return fail('该学校已存在，请直接使用现有词条', 'CONFLICT', {
            existingSchoolId: duplicate.id,
            existingSchoolName: duplicate.schoolName,
          });
        }
        const item: SchoolTerm = {
          id: makeId('school'),
          aliases: [],
          formerNames: [],
          createdBy: appStore.getState().currentUserId,
          createdAt: new Date().toISOString(),
          verifyStatus: getSchoolVerifyStatus(payload.schoolName),
          ...payload,
        };
        schools.unshift(item);
        return ok(item);
      });
    },
    getById(id) {
      return asyncResult(() => ok(schools.find((item) => item.id === id)));
    },
  },
  classGroup: {
    listBySchool(schoolId) {
      return asyncResult(() => ok(classGroups.filter((item) => item.schoolId === schoolId)));
    },
    getById(id) {
      return asyncResult(() => ok(classGroups.find((item) => item.id === id)));
    },
    create(payload: ClassGroupCreateRequest) {
      return asyncResult(() => {
        const duplicates = classGroups.filter(
          (item) =>
            item.schoolId === payload.schoolId &&
            item.anchorType === payload.anchorType &&
            item.anchorYear === payload.anchorYear &&
            item.classNumber === payload.classNumber,
        );
        if (duplicates.length) {
          return ok({ item: undefined, duplicates });
        }
        const currentUserId = appStore.getState().currentUserId;
        const item: ClassGroup = {
          id: makeId('class'),
          displayName: anchorLabel(payload.anchorType, payload.anchorYear, payload.classNumber),
          status: 'pending_activation',
          verifiedMemberCount: 1,
          founderIds: [currentUserId],
          reviewerIds: [currentUserId],
          createdBy: currentUserId,
          createdAt: new Date().toISOString(),
          reviewSlaDays: 7,
          memoryHints: payload.memoryHintsText.split('\n').map((item) => item.trim()).filter(Boolean),
          schoolId: payload.schoolId,
          regionId: payload.regionId,
          anchorType: payload.anchorType,
          anchorYear: payload.anchorYear,
          classNumber: payload.classNumber,
        };
        classGroups.unshift(item);
        ensureMembership(currentUserId, item.id, 'founder');
        appStore.setClass(item.id);
        appStore.setRole('founder');
        pushNotification({
          title: '班级已创建，等待激活',
          content: `${item.displayName} 已创建成功，请继续邀请至少 1 位联合创始人同意，达到 2 位创始人后再由你决定是否激活。`,
          category: 'activation',
          classId: item.id,
          action: 'open_class_pending',
          read: false,
        });
        return ok({ item, duplicates: [] });
      });
    },
    activate(classId) {
      return asyncResult(() => {
        const currentUser = ensureCurrentUser();
        const classGroup = classGroups.find((item) => item.id === classId);
        if (!classGroup) {
          return fail('未找到班级', 'NOT_FOUND', undefined);
        }
        if (classGroup.createdBy !== currentUser.id) {
          return fail('只有首创始人可决定是否激活班级', 'FORBIDDEN', undefined);
        }
        if (classGroup.founderIds.length < 2) {
          return fail('创始人至少达到 2 位后才能激活', 'BAD_REQUEST', undefined);
        }
        return ok(activateClassInternal(classId));
      });
    },
    promoteReviewer(classId, userId) {
      return asyncResult(() => {
        const state = appStore.getState();
        const currentUser = ensureCurrentUser();
        const classGroup = classGroups.find((item) => item.id === classId);
        const candidate = users.find((item) => item.id === userId);
        if (!classGroup) {
          return fail('未找到班级', 'NOT_FOUND', undefined);
        }
        if (!candidate) {
          return fail('未找到补位成员', 'NOT_FOUND', undefined);
        }
        const identity = selectCurrentIdentity({
          state,
          user: currentUser,
          classGroup,
          memberships,
        });
        if (!identity.canManageGovernance) {
          return fail('当前身份不可执行审核人补位', 'FORBIDDEN', undefined);
        }
        const candidateMembership = memberships.find(
          (item) => item.classId === classId && item.userId === userId && item.verifiedStatus === 'verified',
        );
        if (!candidateMembership) {
          return fail('仅已认证成员可补位为审核人', 'BAD_REQUEST', undefined);
        }
        if (classGroup.reviewerIds.includes(userId)) {
          return fail('该成员已在审核人列表中', 'BAD_REQUEST', classGroup);
        }
        classGroup.reviewerIds.push(userId);
        ensureMembership(userId, classId, 'reviewer');
        candidate.privacy.reviewerAvailable = true;
        auditLogs.unshift({
          id: makeId('audit'),
          classId,
          operatorId: currentUser.id,
          actionType: 'reviewer_backfill',
          targetId: userId,
          detail: `${currentUser.realName} 已将 ${candidate.realName} 补位为审核人`,
          createdAt: new Date().toISOString(),
        });
        pushNotification({
          title: '审核人补位完成',
          content: `${classGroup.displayName} 已将 ${candidate.realName} 补位为审核人，审核覆盖已更新。`,
          category: 'review',
          read: false,
        });
        return ok(classGroup);
      });
    },
  },
  founderInvite: {
    listByClass(classId) {
      return asyncResult(() => ok(founderInvites.filter((item) => item.classId === classId)));
    },
    create(payload) {
      return asyncResult(() => {
        const classGroup = classGroups.find((item) => item.id === payload.classId);
        if (!classGroup) {
          return fail('未找到待激活班级', 'NOT_FOUND', undefined);
        }
        if (classGroup.status === 'active') {
          return fail('班级已激活，无需继续发送创始人邀请', 'BAD_REQUEST', undefined);
        }
        const inviteeUser = users.find((item) => item.id === String(payload.inviteeUserId || '').trim());
        if (!inviteeUser) {
          return fail('未找到对应用户ID，请让对方从“我的”页面复制正确ID', 'NOT_FOUND', undefined);
        }
        if (inviteeUser.id === appStore.getState().currentUserId) {
          return fail('不能邀请自己成为联合创始人', 'BAD_REQUEST', undefined);
        }
        if (classGroup.founderIds.includes(inviteeUser.id)) {
          return fail('对方已经在创始人名单中，无需重复邀请', 'BAD_REQUEST', undefined);
        }
        const duplicateInvite = founderInvites.find(
          (item) => item.classId === payload.classId && item.status === 'pending' && item.inviteeUserId === inviteeUser.id,
        );
        if (duplicateInvite) {
          return fail('该邀请对象已在待确认列表中', 'BAD_REQUEST', undefined);
        }
        const item: FounderInvite = {
          id: makeId('invite'),
          classId: payload.classId,
          inviterId: appStore.getState().currentUserId,
          status: 'pending',
          createdAt: new Date().toISOString(),
          inviteeName: inviteeUser.realName,
          inviteeUserId: inviteeUser.id,
          inviteeLookupId: inviteeUser.id,
          inviteeNote: payload.inviteeNote,
        };
        founderInvites.unshift(item);
        pushNotification({
          title: '已发送联合创始人邀请',
          content: `${classGroup.displayName} 已向 ${item.inviteeLookupId || item.inviteeUserId} 发起联合创始人邀请。`,
          category: 'activation',
          classId: payload.classId,
          action: 'open_class_pending',
          read: false,
        });
        pushNotification({
          title: '收到联合创始人邀请',
          content: `${classGroup.displayName} 邀请你成为联合创始人，请先查看并决定是否同意。`,
          category: 'activation',
          classId: payload.classId,
          action: 'open_founder_invite',
          read: false,
        });
        return ok(item);
      });
    },
    accept(inviteId) {
      return asyncResult(() => {
        const item = founderInvites.find((invite) => invite.id === inviteId);
        if (!item) {
          return fail('未找到邀请记录', 'NOT_FOUND', undefined);
        }
        if (item.inviteeUserId && item.inviteeUserId !== appStore.getState().currentUserId) {
          return fail('只有被邀请人本人可确认该联合创始人邀请', 'FORBIDDEN', undefined);
        }
        item.status = 'accepted';
        const classGroup = classGroups.find((group) => group.id === item.classId);
        if (!classGroup) {
          return fail('未找到待激活班级', 'NOT_FOUND', undefined);
        }
        const acceptorId = item.inviteeUserId || appStore.getState().currentUserId;
        if (!classGroup.founderIds.includes(acceptorId)) {
          classGroup.founderIds.push(acceptorId);
        }
        pushNotification({
          title: '联合创始人已同意邀请',
          content: `${classGroup.displayName} 的联合创始人邀请已被接受。若创始人已达 2 位，首创始人现在可决定是否激活班级。`,
          category: 'activation',
          classId: item.classId,
          action: 'open_class_pending',
          read: false,
        });
        pushNotification({
          title: '你已同意成为联合创始人',
          content: `${classGroup.displayName} 已记录你的同意，等待首创始人决定是否正式激活班级。`,
          category: 'activation',
          classId: item.classId,
          action: 'open_class_pending',
          read: false,
        });
        return ok(item);
      });
    },
  },
  joinRequest: {
    listByClass(classId) {
      return asyncResult(() =>
        ok<JoinRequestQueueResponse>({
          items: joinRequests.filter((item) => item.classId === classId),
          rules: [
            '仅创始人 / 审核人且审核职责开启时可处理。',
            '达到 2 位有效审核人后才会真正入班。',
            '有效审核人不足 2 位时，应优先恢复职责或补位 1 位审核人。',
            '拒绝与冷却需服务端继续落地。',
          ],
        }),
      );
    },
    submit(payload: JoinRequestSubmitRequest) {
      return asyncResult(() => {
        const currentUser = ensureCurrentUser();
        const classGroup = classGroups.find((item) => item.id === payload.classId);
        if (!classGroup) {
          return fail('未找到班级', 'NOT_FOUND', undefined);
        }
        if (classGroup.status !== 'active') {
          return fail('班级尚未激活，暂不能提交入班申请', 'BAD_REQUEST', undefined);
        }
        const existingMembership = memberships.find(
          (item) =>
            item.classId === payload.classId &&
            item.userId === currentUser.id &&
            item.verifiedStatus === 'verified',
        );
        if (existingMembership) {
          return fail('你已经是该班级成员，无需重复申请', 'BAD_REQUEST', undefined);
        }
        const existingPending = joinRequests.find(
          (item) =>
            item.classId === payload.classId &&
            item.applicantId === currentUser.id &&
            ['pending', 'cooldown'].includes(item.status),
        );
        if (existingPending) {
          return fail('你已提交过申请，请等待审核或冷却结束', 'BAD_REQUEST', existingPending);
        }
        const item: JoinRequest = {
          id: makeId('join'),
          classId: payload.classId,
          applicantId: currentUser.id,
          relationDesc: payload.relationDesc,
          materialsText: payload.materialsText,
          materialsImages: payload.materialsImages,
          status: 'pending',
          approvalCount: 0,
          reviewerIds: [],
          createdAt: new Date().toISOString(),
          auditTrail: ['已提交，等待 2 位有效审核人处理'],
        };
        joinRequests.unshift(item);
        appStore.setRole('applicant');
        auditLogs.unshift({
          id: makeId('audit'),
          classId: payload.classId,
          operatorId: currentUser.id,
          actionType: 'join_request_created',
          targetId: item.id,
          detail: `${currentUser.realName} 提交入班申请，当前等待 2 位有效审核人处理`,
          createdAt: item.createdAt,
        });
        pushNotification({
          title: '入班申请已提交',
          content: `${classGroup.displayName} 收到新的入班申请，等待两位有效审核人处理。`,
          category: 'review',
          read: false,
        });
        return ok(item);
      });
    },
    review(requestId: string, decision: ReviewDecision) {
      return asyncResult(() => {
        const state = appStore.getState();
        const currentUser = ensureCurrentUser();
        const item = joinRequests.find((request) => request.id === requestId);
        const classGroup = classGroups.find((group) => group.id === item?.classId);
        if (!item || !classGroup) {
          return fail('未找到审核申请', 'NOT_FOUND', undefined);
        }
        const canReview = canReviewRequests({
          actingRole: state.actingRole,
          reviewerAvailable: currentUser.privacy.reviewerAvailable,
          session: state.authSession,
          classStatus: classGroup.status,
        });
        if (!canReview) {
          return fail('当前身份不满足有效审核条件', 'FORBIDDEN', item);
        }
        if (item.status !== 'pending') {
          return fail('当前申请已处理完成，无需重复审核', 'BAD_REQUEST', item);
        }
        if (item.reviewerIds.includes(currentUser.id)) {
          return fail('你已经处理过这条申请，需等待其他有效审核人继续', 'BAD_REQUEST', item);
        }
        if (decision === 'approve') {
          item.reviewerIds.push(currentUser.id);
          item.approvalCount = item.reviewerIds.length;
          item.auditTrail.unshift(`审核人 ${currentUser.realName} 于 ${new Date().toISOString()} 执行通过`);
          if (item.approvalCount >= 2) {
            item.status = 'approved';
            ensureMembership(item.applicantId, item.classId, 'member');
            const applicant = users.find((user) => user.id === item.applicantId);
            if (applicant) {
              ensureUserInClass(applicant.id, item.classId);
            }
            classGroup.verifiedMemberCount = memberships.filter(
              (membership) => membership.classId === item.classId && membership.verifiedStatus === 'verified',
            ).length;
            pushNotification({
              title: '入班申请已通过',
              content: `${classGroup.displayName} 的申请已达到 2 位有效审核人同意。`,
              category: 'review',
              read: false,
            });
          } else {
            item.status = 'pending';
            item.auditTrail.unshift(`当前已获 ${item.approvalCount} / 2 位有效审核人同意`);
          }
        } else {
          item.status = 'rejected';
          item.auditTrail.unshift(`审核人 ${currentUser.realName} 于 ${new Date().toISOString()} 执行驳回，待进入冷却期`);
        }
        auditLogs.unshift({
          id: makeId('audit'),
          classId: item.classId,
          operatorId: currentUser.id,
          actionType: `join_request_${decision}`,
          targetId: requestId,
          detail:
            decision === 'approve'
              ? `申请当前审核进度 ${item.approvalCount} / 2`
              : '申请被驳回，后续应进入冷却与风控复核',
          createdAt: new Date().toISOString(),
        });
        return ok(item);
      });
    },
    remind(classId: string) {
      return asyncResult(() => {
        const classGroup = classGroups.find((item) => item.id === classId);
        if (!classGroup) {
          return fail('未找到班级', 'NOT_FOUND', { notifiedReviewerIds: [], message: '' });
        }
        const pendingItems = joinRequests.filter((item) => item.classId === classId && item.status === 'pending');
        const reviewerPool = classGroup.reviewerIds
          .map((reviewerId) => users.find((user) => user.id === reviewerId))
          .filter((user): user is User => !!user);
        const activeReviewers = reviewerPool.filter((user) => user.privacy.reviewerAvailable);
        const notifiedReviewerIds = activeReviewers.map((user) => user.id);
        const message = pendingItems.length
          ? `已向 ${activeReviewers.map((user) => user.realName).join('、') || '暂无有效审核人'} 发送提醒`
          : '当前没有待处理申请，无需发送提醒';

        pushNotification({
          title: pendingItems.length ? '已发送审核提醒' : '审核队列为空',
          content: pendingItems.length
            ? `${classGroup.displayName} 当前有 ${pendingItems.length} 条待处理申请，请优先由有效审核人处理。`
            : `${classGroup.displayName} 当前没有待审核申请。`,
          category: 'review',
          read: false,
        });

        auditLogs.unshift({
          id: makeId('audit'),
          classId,
          operatorId: appStore.getState().currentUserId,
          actionType: 'join_request_remind',
          targetId: classId,
          detail: pendingItems.length
            ? `触发审核提醒，通知 ${notifiedReviewerIds.length} 位有效审核人`
            : '尝试触发审核提醒，但当前队列为空',
          createdAt: new Date().toISOString(),
        });

        return ok({ notifiedReviewerIds, message });
      });
    },
  },
  messageBoard: {
    list(classId) {
      return asyncResult(() =>
        ok(
          posts
            .filter((item) => item.classId === classId)
            .sort((left, right) => {
              if (left.type !== right.type) {
                return left.type === 'announcement' ? -1 : 1;
              }
              return left.createdAt < right.createdAt ? 1 : -1;
            }),
        ),
      );
    },
    create(payload) {
      return asyncResult(() => {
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
        return ok(true);
      });
    },
    remove(postId) {
      return asyncResult(() => {
        const index = posts.findIndex((item) => item.id === postId);
        if (index < 0) {
          return fail('未找到留言', 'NOT_FOUND', false);
        }
        const item = posts[index];
        const state = appStore.getState();
        const allowed = item.authorId === state.currentUserId || ['founder', 'reviewer'].includes(state.actingRole);
        if (!allowed) {
          return fail('只有作者或班级治理角色可删除', 'FORBIDDEN', false);
        }
        posts.splice(index, 1);
        auditLogs.unshift({
          id: makeId('audit'),
          classId: item.classId,
          operatorId: state.currentUserId,
          actionType: 'message_board_remove',
          targetId: postId,
          detail: `删除${item.type === 'announcement' ? '公告' : '留言'}：${item.content.slice(0, 24)}`,
          createdAt: new Date().toISOString(),
        });
        return ok(true);
      });
    },
  },
  crossClass: {
    search(keyword, schoolId) {
      return asyncResult(() => {
        const state = appStore.getState();
        const currentUser = ensureCurrentUser();
        const sourceClass = getClassGroupById(state.selectedClassId);
        const identity = selectCurrentIdentity({
          state,
          user: currentUser,
          classGroup: sourceClass,
          memberships,
        });
        if (!identity.canUseCrossClass || !identity.isClassMember || !sourceClass) {
          return fail('当前身份暂不支持跨班找人，请先完成认证并切换到已认证班级身份', 'FORBIDDEN', []);
        }
        const normalized = keyword.trim();
        const result = crossClassLeads.filter((item) => {
          const targetUser = users.find((user) => user.id === item.targetUserId);
          if (!targetUser) {
            return false;
          }
          return (
            item.schoolId === schoolId &&
            item.acceptsCrossClass &&
            item.targetUserId !== currentUser.id &&
            canReachByScope({
              requester: currentUser,
              target: targetUser,
              sourceClass,
              targetClass: getUserPrimaryClass(targetUser),
            }) &&
            (!normalized || item.classHint.includes(normalized) || item.maskedName.includes(normalized))
          );
        });
        return ok(result);
      });
    },
    listReachable() {
      return asyncResult(() =>
        ok(
          crossClassLeads.filter((item) => {
            if (!item.acceptsCrossClass) {
              return false;
            }
            const targetUser = users.find((user) => user.id === item.targetUserId);
            return !!getUserPrimaryClass(targetUser);
          }),
        ),
      );
    },
  },
  contact: {
    list() {
      return asyncResult(() => ok(contactRequests));
    },
    submit(payload: ContactSubmitRequest) {
      return asyncResult(() => {
        const state = appStore.getState();
        const currentUser = ensureCurrentUser();
        const targetUser = users.find((item) => item.id === payload.toUserId);
        const classGroup = classGroups.find((item) => item.id === payload.sourceClassId);
        if (!targetUser) {
          return fail('未找到目标用户', 'NOT_FOUND', undefined);
        }
        if (!classGroup) {
          return fail('未找到来源班级', 'NOT_FOUND', undefined);
        }
        if (payload.toUserId === currentUser.id) {
          return fail('不能给自己发起联系申请', 'BAD_REQUEST', undefined);
        }
        const identity = selectCurrentIdentity({
          state,
          user: currentUser,
          classGroup,
          memberships,
        });
        if (!identity.isClassMember) {
          return fail('仅已认证成员可发起联系申请', 'FORBIDDEN', undefined);
        }
        if (payload.requestType === 'cross_class') {
          const lead = crossClassLeads.find((item) => item.targetUserId === payload.toUserId);
          const targetClass = getUserPrimaryClass(targetUser);
          if (
            !lead ||
            !lead.acceptsCrossClass ||
            !canReachByScope({
              requester: currentUser,
              target: targetUser,
              sourceClass: classGroup,
              targetClass,
            })
          ) {
            return fail('目标用户当前未开放跨班联系', 'FORBIDDEN', undefined);
          }
        }
        const duplicatePending = contactRequests.find(
          (item) =>
            item.fromUserId === currentUser.id &&
            item.toUserId === payload.toUserId &&
            item.sourceClassId === payload.sourceClassId &&
            item.requestType === payload.requestType &&
            item.status === 'pending',
        );
        if (duplicatePending) {
          return fail('你已发送过待处理联系申请，请勿重复提交', 'BAD_REQUEST', duplicatePending);
        }
        const cooldownRecord = getContactCooldownRecord(currentUser.id, payload.toUserId);
        if (cooldownRecord) {
          return fail(
            `你最近已向该用户发起过联系申请，请在 ${CONTACT_DUPLICATE_COOLDOWN_HOURS} 小时冷却后再试`,
            'TOO_MANY_REQUESTS',
            cooldownRecord,
          );
        }
        const recentRequests = getRecentContactRequests(currentUser.id);
        const recentWindowCount = recentRequests.filter((item) => isWithinMinutes(item.createdAt, CONTACT_RATE_LIMIT_WINDOW_MINUTES)).length;
        if (recentWindowCount >= CONTACT_RATE_LIMIT_MAX_IN_WINDOW) {
          return fail(
            `联系申请过于频繁，请稍后再试（${CONTACT_RATE_LIMIT_WINDOW_MINUTES} 分钟内最多 ${CONTACT_RATE_LIMIT_MAX_IN_WINDOW} 次）`,
            'RATE_LIMITED',
            undefined,
          );
        }
        const recentDailyCount = recentRequests.filter((item) => isWithinHours(item.createdAt, 24)).length;
        if (recentDailyCount >= CONTACT_DAILY_LIMIT) {
          return fail(`今日联系申请次数已达上限（${CONTACT_DAILY_LIMIT} 次）`, 'RATE_LIMITED', undefined);
        }
        const item: ContactRequest = {
          id: makeId('contact'),
          fromUserId: currentUser.id,
          toUserId: payload.toUserId,
          sourceClassId: payload.sourceClassId,
          relationDesc: payload.relationDesc,
          requestType: payload.requestType,
          status: 'pending',
          createdAt: new Date().toISOString(),
        };
        contactRequests.unshift(item);
        auditLogs.unshift({
          id: makeId('audit'),
          classId: payload.sourceClassId,
          operatorId: currentUser.id,
          actionType: `contact_request_${payload.requestType}`,
          targetId: item.id,
          detail: `${currentUser.realName} 向 ${targetUser.realName} 发起${payload.requestType === 'cross_class' ? '跨班' : '本班'}联系申请`,
          createdAt: item.createdAt,
        });
        pushNotification({
          title: '联系申请已发送',
          content: `${currentUser.realName} 已向 ${targetUser.realName} 发起${payload.requestType === 'cross_class' ? '跨班' : '本班'}联系申请。`,
          category: 'contact',
          read: false,
        });
        return ok(item);
      });
    },
  },
  notification: {
    list() {
      return asyncResult(() => ok(notifications));
    },
    markRead(notificationId: string) {
      return asyncResult(() => {
        const target = notifications.find((item) => item.id === notificationId);
        if (!target) {
          return fail('未找到通知', 'NOT_FOUND', { id: notificationId, read: false });
        }
        target.read = true;
        return ok({ id: notificationId, read: true });
      });
    },
  },
  governance: {
    listAuditLogs(classId) {
      return asyncResult(() => ok(auditLogs.filter((item) => item.classId === classId)));
    },
    submitFeedback(payload: GovernanceFeedbackRequest) {
      return asyncResult(() => {
        const currentUser = ensureCurrentUser();
        const targetClass = classGroups.find((group) => group.id === payload.targetId);
        const targetSchool = schools.find((school) => school.id === payload.targetId);
        const fallbackClassId = appStore.getState().selectedClassId || classGroups.find((group) => group.schoolId === payload.targetId)?.id || '';
        const auditClassId = targetClass?.id || fallbackClassId;
        const targetLabel = targetClass?.displayName || targetSchool?.schoolName || payload.targetId;

        const item = {
          id: makeId('feedback'),
          targetId: payload.targetId,
          feedbackType: payload.feedbackType,
          reporterId: currentUser.id,
          content: payload.content,
          status: 'pending',
          createdAt: new Date().toISOString(),
        };
        feedbacks.unshift(item);
        if (auditClassId) {
          auditLogs.unshift({
            id: makeId('audit'),
            classId: auditClassId,
            operatorId: currentUser.id,
            actionType: `governance_feedback_${payload.feedbackType}`,
            targetId: item.id,
            detail: `${currentUser.realName} 提交了治理反馈（${targetLabel}）：${payload.content.slice(0, 32)}`,
            createdAt: item.createdAt,
          });
        }
        pushNotification({
          title: '收到治理反馈',
          content: `${currentUser.realName} 提交了关于 ${targetLabel} 的反馈，等待官方复核。`,
          category: 'system',
          read: false,
        });
        return ok(item);
      });
    },
  },
};
