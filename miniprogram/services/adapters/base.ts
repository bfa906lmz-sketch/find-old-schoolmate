import {
  AppState,
  AuditLog,
  AuthSession,
  ClassGroup,
  ContactRequest,
  CrossClassLead,
  FounderInvite,
  MessageBoardPost,
  NotificationItem,
  OfficialFeedback,
  PrivacySettings,
  RegionNode,
  ReviewDecision,
  SchoolTerm,
  User,
  UserIdentity,
} from '../../types/domain';
import {
  ApiResult,
  ClassGroupCreateRequest,
  ContactSubmitRequest,
  GovernanceFeedbackRequest,
  JoinRequestQueueResponse,
  JoinRequestSubmitRequest,
  SchoolVerifyRequest,
} from '../../types/api';

export interface ServiceAdapter {
  readonly source: AppState['dataSource'];
  auth: {
    getSession(): Promise<ApiResult<AuthSession>>;
    initializeProfile(payload?: {
      realName?: string;
      nickname?: string;
      avatar?: string;
      intro?: string;
    }): Promise<ApiResult<{ user: User; session: AuthSession }>>;
    loginWithWechat(): Promise<ApiResult<AuthSession>>;
    bindPhoneNumber(phoneNumber?: string): Promise<ApiResult<AuthSession>>;
    getCurrentIdentity(): Promise<ApiResult<UserIdentity>>;
    updatePrivacySettings(partial: Partial<PrivacySettings>): Promise<ApiResult<User>>;
  };
  region: {
    listByLevel(level: RegionNode['level'], parentId?: string): Promise<ApiResult<RegionNode[]>>;
    getRegionTrail(regionId: string): Promise<ApiResult<RegionNode[]>>;
  };
  user: {
    getCurrentUser(): Promise<ApiResult<User>>;
    getById(userId: string): Promise<ApiResult<User | undefined>>;
    listClassMembers(classId: string): Promise<ApiResult<Array<{ membership: any; user: User }>>>;
    listMockUsers(): Promise<ApiResult<User[]>>;
  };
  school: {
    search(keyword: string, regionId: string): Promise<ApiResult<SchoolTerm[]>>;
    create(payload: SchoolVerifyRequest): Promise<ApiResult<SchoolTerm>>;
    getById(id: string): Promise<ApiResult<SchoolTerm | undefined>>;
  };
  classGroup: {
    listBySchool(schoolId: string): Promise<ApiResult<ClassGroup[]>>;
    getById(id: string): Promise<ApiResult<ClassGroup | undefined>>;
    create(payload: ClassGroupCreateRequest): Promise<ApiResult<{ item?: ClassGroup; duplicates: ClassGroup[] }>>;
    activate(classId: string): Promise<ApiResult<ClassGroup | undefined>>;
    promoteReviewer(classId: string, userId: string): Promise<ApiResult<ClassGroup | undefined>>;
  };
  founderInvite: {
    listByClass(classId: string): Promise<ApiResult<FounderInvite[]>>;
    create(payload: { classId: string; inviteeUserId: string; inviteeNote: string }): Promise<ApiResult<FounderInvite>>;
    accept(inviteId: string): Promise<ApiResult<FounderInvite | undefined>>;
  };
  joinRequest: {
    listByClass(classId: string): Promise<ApiResult<JoinRequestQueueResponse>>;
    submit(payload: JoinRequestSubmitRequest): Promise<ApiResult<any>>;
    review(requestId: string, decision: ReviewDecision): Promise<ApiResult<any>>;
    remind(classId: string): Promise<ApiResult<{ notifiedReviewerIds: string[]; message: string }>>;
  };
  messageBoard: {
    list(classId: string): Promise<ApiResult<MessageBoardPost[]>>;
    create(payload: { classId: string; content: string; type: 'post' | 'announcement' }): Promise<ApiResult<boolean>>;
    remove(postId: string): Promise<ApiResult<boolean>>;
  };
  crossClass: {
    search(keyword: string, schoolId: string): Promise<ApiResult<CrossClassLead[]>>;
    listReachable(): Promise<ApiResult<CrossClassLead[]>>;
  };
  contact: {
    list(): Promise<ApiResult<ContactRequest[]>>;
    submit(payload: ContactSubmitRequest): Promise<ApiResult<ContactRequest>>;
  };
  notification: {
    list(): Promise<ApiResult<NotificationItem[]>>;
    markRead(notificationId: string): Promise<ApiResult<{ id: string; read: boolean }>>;
  };
  governance: {
    listAuditLogs(classId: string): Promise<ApiResult<AuditLog[]>>;
    submitFeedback(payload: GovernanceFeedbackRequest): Promise<ApiResult<OfficialFeedback>>;
  };
}
