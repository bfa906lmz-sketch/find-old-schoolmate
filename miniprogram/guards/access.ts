import { AuthSession, ClassStatus, UserRole } from '../types/domain';

export function isAuthenticated(session: AuthSession): boolean {
  return session.loginStatus !== 'anonymous';
}

export function isProfileReady(session: AuthSession): boolean {
  return session.profileStatus === 'ready';
}

export function isVerifiedMemberRole(role: UserRole): boolean {
  return ['member', 'founder', 'reviewer'].includes(role);
}

export function canUseCrossClass(role: UserRole, session: AuthSession): boolean {
  return isVerifiedMemberRole(role) && isProfileReady(session);
}

export function canReviewRequests(params: {
  actingRole: UserRole;
  reviewerAvailable: boolean;
  session: AuthSession;
  classStatus?: ClassStatus;
}): boolean {
  const { actingRole, reviewerAvailable, session, classStatus } = params;
  const roleAllowed = ['founder', 'reviewer'].includes(actingRole);
  const classAllowed = !classStatus || classStatus === 'active';
  return roleAllowed && reviewerAvailable && isProfileReady(session) && classAllowed;
}

export function canManageGovernance(role: UserRole, session: AuthSession): boolean {
  return ['founder', 'reviewer'].includes(role) && isProfileReady(session);
}

export function canEditPermissionSettings(session: AuthSession): boolean {
  return isAuthenticated(session) && isProfileReady(session);
}
