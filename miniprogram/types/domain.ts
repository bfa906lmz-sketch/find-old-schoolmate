export type UserRole = 'guest' | 'applicant' | 'member' | 'founder' | 'reviewer';
export type SchoolType = 'primary' | 'middle' | 'high' | 'other';
export type VerifyStatus = 'verified' | 'pending_review';
export type ClassStatus = 'pending_activation' | 'active';
export type AnchorType = 'enrollment' | 'graduation';
export type InviteStatus = 'pending' | 'accepted' | 'expired';
export type JoinRequestStatus = 'pending' | 'approved' | 'rejected' | 'cooldown';
export type ContactRequestType = 'same_class' | 'cross_class';
export type RequestStatus = 'pending' | 'approved' | 'rejected';
export type ReviewDecision = 'approve' | 'reject';
export type FeedbackType =
  | 'school_duplicate'
  | 'class_duplicate'
  | 'wrong_school_name'
  | 'wrong_class_info'
  | 'misbuilt_entry';
export type MessageType = 'post' | 'announcement';
export type MessageStatus = 'visible' | 'hidden';
export type CrossClassScope = 'closed' | 'same_school' | 'same_region' | 'nearby_years' | 'all_verified';
export type DataSourceMode = 'mock' | 'cloud';
export type LoginStatus = 'anonymous' | 'wechat_logged_in' | 'phone_bound' | 'profile_ready';
export type ProfileStatus = 'missing' | 'initializing' | 'ready';

export interface RegionNode {
  id: string;
  parentId?: string;
  level: 'province' | 'city' | 'district';
  name: string;
}

export interface PrivacySettings {
  showAvatar: boolean;
  showContact: boolean;
  crossClassScope: CrossClassScope;
  reviewerAvailable: boolean;
}

export interface User {
  id: string;
  realName: string;
  nickname: string;
  avatar: string;
  wechatBound: boolean;
  phoneBound: boolean;
  profileInitialized: boolean;
  intro: string;
  lastActiveAt: string;
  classIds: string[];
  privacy: PrivacySettings;
}

export interface SchoolTerm {
  id: string;
  regionId: string;
  schoolName: string;
  schoolType: SchoolType;
  aliases: string[];
  formerNames: string[];
  remark: string;
  verifyStatus: VerifyStatus;
  createdBy: string;
  createdAt: string;
}

export interface ClassGroup {
  id: string;
  schoolId: string;
  regionId: string;
  anchorType: AnchorType;
  anchorYear: number;
  classNumber: number;
  displayName: string;
  status: ClassStatus;
  memoryHints: string[];
  verifiedMemberCount: number;
  founderIds: string[];
  reviewerIds: string[];
  createdBy: string;
  createdAt: string;
  reviewSlaDays: number;
}

export interface Membership {
  id: string;
  userId: string;
  classId: string;
  role: 'member' | 'founder' | 'reviewer';
  verifiedStatus: 'verified' | 'pending';
  joinedAt: string;
}

export interface JoinRequest {
  id: string;
  classId: string;
  applicantId: string;
  relationDesc: string;
  materialsText: string;
  materialsImages: string[];
  status: JoinRequestStatus;
  approvalCount: number;
  reviewerIds: string[];
  createdAt: string;
  auditTrail: string[];
}

export interface FounderInvite {
  id: string;
  classId: string;
  inviterId: string;
  inviteeName: string;
  inviteeUserId?: string;
  inviteeLookupId?: string;
  acceptedBy?: string;
  inviteeNote: string;
  status: InviteStatus;
  createdAt: string;
}

export interface MessageBoardPost {
  id: string;
  classId: string;
  authorId: string;
  content: string;
  type: MessageType;
  status: MessageStatus;
  createdAt: string;
  replyCount: number;
}

export interface ContactRequest {
  id: string;
  fromUserId: string;
  toUserId: string;
  sourceClassId: string;
  relationDesc: string;
  requestType: ContactRequestType;
  status: RequestStatus;
  createdAt: string;
}

export interface CrossClassLead {
  id: string;
  targetUserId: string;
  schoolId: string;
  regionId: string;
  classHint: string;
  maskedName: string;
  acceptsCrossClass: boolean;
  tags: string[];
}

export interface NotificationItem {
  id: string;
  title: string;
  content: string;
  category: 'review' | 'system' | 'contact' | 'activation' | 'class_group';
  classId?: string;
  action?: 'open_founder_invite' | 'open_class_pending';
  createdAt: string;
  read: boolean;
}

export interface AuditLog {
  id: string;
  classId: string;
  operatorId: string;
  actionType: string;
  targetId: string;
  detail: string;
  createdAt: string;
}

export interface OfficialFeedback {
  id: string;
  feedbackType: FeedbackType;
  targetId: string;
  reporterId: string;
  content: string;
  status: 'pending' | 'processing' | 'resolved';
  createdAt: string;
}

export interface AuthSession {
  loginStatus: LoginStatus;
  profileStatus: ProfileStatus;
  wechatBound: boolean;
  phoneBound: boolean;
  initialized: boolean;
  lastLoginAt: string;
}

export interface UserIdentity {
  userId: string;
  classId: string;
  actingRole: UserRole;
  actualRoles: UserRole[];
  isClassMember: boolean;
  isFounder: boolean;
  isReviewer: boolean;
  classIsActive: boolean;
  hasVerifiedMembership: boolean;
  canUseCrossClass: boolean;
  canReview: boolean;
  canManageGovernance: boolean;
  phoneBound: boolean;
  profileReady: boolean;
}

export interface AppState {
  currentUserId: string;
  actingRole: UserRole;
  selectedRegionId: string;
  selectedSchoolId: string;
  selectedClassId: string;
  dataSource: DataSourceMode;
  authSession: AuthSession;
}
