import {
  AnchorType,
  ContactRequestType,
  FeedbackType,
  JoinRequest,
  ReviewDecision,
  SchoolType,
  VerifyStatus,
} from './domain';

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiMeta {
  requestId: string;
  source: 'mock' | 'cloud';
  fallbackToMock?: boolean;
  todo?: string[];
}

export interface ApiResult<T> {
  success: boolean;
  data: T;
  error?: ApiError;
  meta: ApiMeta;
}

export interface SchoolVerifyRequest {
  regionId: string;
  schoolName: string;
  schoolType: SchoolType;
  remark: string;
}

export interface SchoolVerifyResponse {
  verifyStatus: VerifyStatus;
  regionId: string;
  schoolName: string;
  normalizedAliases: string[];
  todo: string;
}

export interface ClassGroupCreateRequest {
  schoolId: string;
  regionId: string;
  anchorType: AnchorType;
  anchorYear: number;
  classNumber: number;
  memoryHintsText: string;
}

export interface JoinRequestSubmitRequest {
  classId: string;
  relationDesc: string;
  materialsText: string;
  materialsImages: string[];
}

export interface JoinRequestReviewRequest {
  requestId: string;
  decision: ReviewDecision;
}

export interface CrossClassSearchRequest {
  schoolId: string;
  keyword: string;
}

export interface ContactSubmitRequest {
  toUserId: string;
  sourceClassId: string;
  relationDesc: string;
  requestType: ContactRequestType;
}

export interface GovernanceFeedbackRequest {
  targetId: string;
  feedbackType: FeedbackType;
  content: string;
}

export interface JoinRequestQueueResponse {
  items: JoinRequest[];
  rules: string[];
}
