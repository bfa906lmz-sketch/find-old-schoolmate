import { DATA_SOURCE_OPTIONS } from '../config/env';
import { canManageGovernance, canReviewRequests, canUseCrossClass } from '../guards/access';
import {
  AppState,
  AuthSession,
  ClassGroup,
  Membership,
  User,
  UserIdentity,
  UserRole,
} from '../types/domain';
import { roleLabel } from '../utils/format';

const loginStatusLabels: Record<AuthSession['loginStatus'], string> = {
  anonymous: '未登录',
  wechat_logged_in: '微信已登录，待绑手机号',
  phone_bound: '已绑定手机号，待补齐档案',
  profile_ready: '已完成基础登录与档案初始化',
};

const profileStatusLabels: Record<AuthSession['profileStatus'], string> = {
  missing: '未初始化',
  initializing: '初始化中',
  ready: '已初始化',
};

export function selectDataSourceOption(value: AppState['dataSource']) {
  return DATA_SOURCE_OPTIONS.find((item) => item.value === value) || DATA_SOURCE_OPTIONS[0];
}

export function selectLoginStatusText(session: AuthSession): string {
  return loginStatusLabels[session.loginStatus];
}

export function selectProfileStatusText(session: AuthSession): string {
  return profileStatusLabels[session.profileStatus];
}

function uniqRoles(roles: UserRole[]): UserRole[] {
  return roles.filter((role, index) => roles.indexOf(role) === index);
}

export function selectCurrentIdentity(params: {
  state: AppState;
  user?: User;
  classGroup?: ClassGroup;
  memberships?: Membership[];
  reviewerAvailable?: boolean;
}): UserIdentity {
  const { state, user, classGroup, memberships = [], reviewerAvailable = user?.privacy.reviewerAvailable || false } = params;
  const userId = user?.id || state.currentUserId;
  const classId = classGroup?.id || state.selectedClassId;
  const roles: UserRole[] = [];
  const isActiveClass = classGroup?.status === 'active';
  const classMembership = memberships.find(
    (item) => item.classId === classId && item.userId === userId && item.verifiedStatus === 'verified',
  );

  if (isActiveClass && classMembership) {
    roles.push('member');
  }
  if (isActiveClass && classGroup?.founderIds.includes(userId)) {
    roles.push('founder');
  }
  if (isActiveClass && classGroup?.reviewerIds.includes(userId)) {
    roles.push('reviewer');
  }
  if (!roles.length && state.actingRole === 'applicant') {
    roles.push('applicant');
  }
  if (!roles.length) {
    roles.push('guest');
  }

  const actualRoles = uniqRoles(roles);
  const hasVerifiedMembership = !!classMembership;
  const isClassMember = isActiveClass && hasVerifiedMembership;

  return {
    userId,
    classId,
    actingRole: state.actingRole,
    actualRoles,
    isClassMember,
    isFounder: isActiveClass && actualRoles.includes('founder'),
    isReviewer: isActiveClass && actualRoles.includes('reviewer'),
    classIsActive: !!isActiveClass,
    hasVerifiedMembership,
    canUseCrossClass: canUseCrossClass(state.actingRole, state.authSession),
    canReview: canReviewRequests({
      actingRole: state.actingRole,
      reviewerAvailable,
      session: state.authSession,
      classStatus: classGroup?.status,
    }),
    canManageGovernance: canManageGovernance(state.actingRole, state.authSession),
    phoneBound: !!user?.phoneBound,
    profileReady: state.authSession.profileStatus === 'ready',
  };
}

export function selectIdentityText(identity: UserIdentity): string {
  const actual = identity.actualRoles.map((role) => roleLabel(role)).join(' / ');
  return `当前切换身份 ${roleLabel(identity.actingRole)}，真实权限 ${actual}`;
}
