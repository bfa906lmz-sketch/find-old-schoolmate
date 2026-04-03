import {
  AppState,
  AuditLog,
  ClassGroup,
  ContactRequest,
  CrossClassLead,
  FounderInvite,
  JoinRequest,
  Membership,
  MessageBoardPost,
  NotificationItem,
  OfficialFeedback,
  RegionNode,
  SchoolTerm,
  User,
} from '../types/domain';
import { DEFAULT_DATA_SOURCE } from '../config/env';
import { maskName } from '../utils/privacy';

const now = '2026-03-31 10:00';

export const regions: RegionNode[] = [
  { id: 'p-gd', level: 'province', name: '广东省' },
  { id: 'c-sz', parentId: 'p-gd', level: 'city', name: '深圳市' },
  { id: 'd-ns', parentId: 'c-sz', level: 'district', name: '南山区' },
  { id: 'd-ft', parentId: 'c-sz', level: 'district', name: '福田区' },
  { id: 'p-hn', level: 'province', name: '湖南省' },
  { id: 'c-cs', parentId: 'p-hn', level: 'city', name: '长沙市' },
  { id: 'd-yl', parentId: 'c-cs', level: 'district', name: '岳麓区' },
];

export const users: User[] = [
  {
    id: 'u-me',
    realName: '赵昭',
    nickname: '昭昭',
    avatar: 'https://dummyimage.com/100x100/d9c5b2/5f4633&text=%E8%B5%B5',
    wechatBound: true,
    phoneBound: false,
    profileInitialized: true,
    intro: '1999 级旧同学发起人',
    lastActiveAt: now,
    classIds: ['c-1999-1'],
    privacy: {
      showAvatar: true,
      showContact: false,
      crossClassScope: 'same_school',
      reviewerAvailable: true,
    },
  },
  {
    id: 'u-liming',
    realName: '李明',
    nickname: '阿明',
    avatar: 'https://dummyimage.com/100x100/cab9aa/5f4633&text=%E6%9D%8E',
    wechatBound: true,
    phoneBound: true,
    profileInitialized: true,
    intro: '还记得操场边那棵大树',
    lastActiveAt: '2026-03-29 18:00',
    classIds: ['c-1999-1'],
    privacy: {
      showAvatar: false,
      showContact: false,
      crossClassScope: 'nearby_years',
      reviewerAvailable: false,
    },
  },
  {
    id: 'u-zhangqiang',
    realName: '张强',
    nickname: '强子',
    avatar: 'https://dummyimage.com/100x100/cdb8a0/5f4633&text=%E5%BC%A0',
    wechatBound: true,
    phoneBound: true,
    profileInitialized: true,
    intro: '同校 2000 级，可接收跨班申请',
    lastActiveAt: '2026-03-30 20:10',
    classIds: ['c-2000-2'],
    privacy: {
      showAvatar: true,
      showContact: true,
      crossClassScope: 'all_verified',
      reviewerAvailable: true,
    },
  },
  {
    id: 'u-chenyan',
    realName: '陈燕',
    nickname: '燕子',
    avatar: 'https://dummyimage.com/100x100/dbc9b4/5f4633&text=%E9%99%88',
    wechatBound: true,
    phoneBound: true,
    profileInitialized: true,
    intro: '审核人，近期在线',
    lastActiveAt: '2026-03-31 08:20',
    classIds: ['c-1999-1'],
    privacy: {
      showAvatar: true,
      showContact: false,
      crossClassScope: 'same_region',
      reviewerAvailable: true,
    },
  },
  {
    id: 'u-wangxiao',
    realName: '王晓',
    nickname: '小晓',
    avatar: 'https://dummyimage.com/100x100/d8c7ba/5f4633&text=%E7%8E%8B',
    wechatBound: false,
    phoneBound: false,
    profileInitialized: false,
    intro: '还在核对是不是当年的 1 班同学',
    lastActiveAt: '2026-03-28 21:00',
    classIds: [],
    privacy: {
      showAvatar: false,
      showContact: false,
      crossClassScope: 'closed',
      reviewerAvailable: false,
    },
  },
];

export const schools: SchoolTerm[] = [
  {
    id: 's-ns-experiment',
    regionId: 'd-ns',
    schoolName: '南山实验学校',
    schoolType: 'middle',
    aliases: ['南实'],
    formerNames: [],
    remark: '九年一贯制，MVP mock 校验通过',
    verifyStatus: 'verified',
    createdBy: 'u-me',
    createdAt: '2026-03-01 12:00',
  },
  {
    id: 's-ns-no1',
    regionId: 'd-ns',
    schoolName: '南山第一中学',
    schoolType: 'high',
    aliases: ['南山一中'],
    formerNames: [],
    remark: '支持按地区 + 学校名模糊搜索',
    verifyStatus: 'verified',
    createdBy: 'u-chenyan',
    createdAt: '2026-03-03 10:00',
  },
];

export const classGroups: ClassGroup[] = [
  {
    id: 'c-1999-1',
    schoolId: 's-ns-experiment',
    regionId: 'd-ns',
    anchorType: 'enrollment',
    anchorYear: 1999,
    classNumber: 1,
    displayName: '1999 年入学 1 班',
    status: 'active',
    memoryHints: ['班主任姓黄', '春游去过世界之窗', '教室在教学楼东侧'],
    verifiedMemberCount: 18,
    founderIds: ['u-me', 'u-chenyan'],
    reviewerIds: ['u-me', 'u-chenyan'],
    createdBy: 'u-me',
    createdAt: '2026-03-04 11:00',
    reviewSlaDays: 2,
  },
  {
    id: 'c-2000-2',
    schoolId: 's-ns-experiment',
    regionId: 'd-ns',
    anchorType: 'graduation',
    anchorYear: 2000,
    classNumber: 2,
    displayName: '2000 年毕业 2 班',
    status: 'active',
    memoryHints: ['体育委员姓张', '广播操比赛拿过奖'],
    verifiedMemberCount: 11,
    founderIds: ['u-zhangqiang'],
    reviewerIds: ['u-zhangqiang'],
    createdBy: 'u-zhangqiang',
    createdAt: '2026-03-06 14:00',
    reviewSlaDays: 7,
  },
  {
    id: 'c-2001-pending',
    schoolId: 's-ns-no1',
    regionId: 'd-ns',
    anchorType: 'enrollment',
    anchorYear: 2001,
    classNumber: 3,
    displayName: '2001 年入学 3 班',
    status: 'pending_activation',
    memoryHints: ['英语老师姓苏', '班歌是《同桌的你》'],
    verifiedMemberCount: 1,
    founderIds: ['u-me'],
    reviewerIds: ['u-me'],
    createdBy: 'u-me',
    createdAt: '2026-03-20 09:20',
    reviewSlaDays: 7,
  },
];

export const memberships: Membership[] = [
  { id: 'm-1', userId: 'u-me', classId: 'c-1999-1', role: 'founder', verifiedStatus: 'verified', joinedAt: '2026-03-04 11:00' },
  { id: 'm-2', userId: 'u-chenyan', classId: 'c-1999-1', role: 'reviewer', verifiedStatus: 'verified', joinedAt: '2026-03-04 11:20' },
  { id: 'm-3', userId: 'u-liming', classId: 'c-1999-1', role: 'member', verifiedStatus: 'verified', joinedAt: '2026-03-07 13:00' },
  { id: 'm-4', userId: 'u-zhangqiang', classId: 'c-2000-2', role: 'founder', verifiedStatus: 'verified', joinedAt: '2026-03-06 14:00' },
];

export const joinRequests: JoinRequest[] = [
  {
    id: 'j-1',
    classId: 'c-1999-1',
    applicantId: 'u-me',
    relationDesc: '我是原班同学，记得班主任姓黄，座位靠窗第二排。',
    materialsText: '可补充毕业照局部截图和同学姓名线索。',
    materialsImages: [],
    status: 'pending',
    approvalCount: 1,
    reviewerIds: ['u-chenyan'],
    createdAt: '2026-03-31 09:40',
    auditTrail: ['已由 陈燕 通过第 1 / 2 次审核', '已提交，等待 2 位有效审核人处理'],
  },
];

export const founderInvites: FounderInvite[] = [
  {
    id: 'fi-1',
    classId: 'c-2001-pending',
    inviterId: 'u-me',
    inviteeName: '王琳',
    inviteeNote: '记得一起参加合唱团，可作为第二创始人确认班级真实性。',
    status: 'pending',
    createdAt: '2026-03-20 09:30',
  },
];

export const posts: MessageBoardPost[] = [
  {
    id: 'p-1',
    classId: 'c-1999-1',
    authorId: 'u-chenyan',
    content: '本周先补齐创始人邀请和审核值班表，留言板只保留找人相关内容。',
    type: 'announcement',
    status: 'visible',
    createdAt: '2026-03-30 19:00',
    replyCount: 2,
  },
  {
    id: 'p-2',
    classId: 'c-1999-1',
    authorId: 'u-liming',
    content: '有人还记得 2001 年春游时和我们同车的隔壁班同学吗？',
    type: 'post',
    status: 'visible',
    createdAt: '2026-03-31 08:30',
    replyCount: 1,
  },
];

export const contactRequests: ContactRequest[] = [
  {
    id: 'cr-1',
    fromUserId: 'u-me',
    toUserId: 'u-zhangqiang',
    sourceClassId: 'c-1999-1',
    relationDesc: '可能是同校合唱队同学，想核对当年活动照片。',
    requestType: 'cross_class',
    status: 'pending',
    createdAt: '2026-03-31 08:50',
  },
];

export const crossClassLeads: CrossClassLead[] = [
  {
    id: 'lead-1',
    targetUserId: 'u-zhangqiang',
    schoolId: 's-ns-experiment',
    regionId: 'd-ns',
    classHint: '2000 年毕业 2 班',
    maskedName: maskName('张强'),
    acceptsCrossClass: true,
    tags: ['同校', '可接收跨班申请'],
  },
  {
    id: 'lead-2',
    targetUserId: 'u-liming',
    schoolId: 's-ns-experiment',
    regionId: 'd-ns',
    classHint: '1999 年入学 1 班',
    maskedName: maskName('李明'),
    acceptsCrossClass: false,
    tags: ['同班成员', '当前关闭跨班申请'],
  },
];

export const notifications: NotificationItem[] = [
  {
    id: 'n-1',
    title: '班级激活仍缺 1 位创始人',
    content: '2001 年入学 3 班仍处于待激活状态，请继续邀请可信的共同创始人。',
    category: 'activation',
    createdAt: '2026-03-31 09:00',
    read: false,
  },
  {
    id: 'n-2',
    title: '入班申请待处理',
    content: '1999 年入学 1 班收到 1 条待审核申请，需两位有效审核人同意。',
    category: 'review',
    createdAt: '2026-03-31 09:45',
    read: false,
  },
  {
    id: 'n-3',
    title: '收到跨班联系申请',
    content: '张_强 可联系线索收到 1 条来自认证成员的跨班申请。',
    category: 'contact',
    createdAt: '2026-03-31 08:55',
    read: true,
  },
];

export const auditLogs: AuditLog[] = [
  {
    id: 'a-1',
    classId: 'c-1999-1',
    operatorId: 'u-chenyan',
    actionType: 'join_request_created',
    targetId: 'j-1',
    detail: '申请提交成功，进入双审核流程。',
    createdAt: '2026-03-31 09:40',
  },
];

export const feedbacks: OfficialFeedback[] = [];

export const initialState: AppState = {
  currentUserId: 'u-me',
  actingRole: 'member',
  selectedRegionId: 'd-ns',
  selectedSchoolId: 's-ns-experiment',
  selectedClassId: 'c-1999-1',
  dataSource: DEFAULT_DATA_SOURCE,
  authSession: {
    loginStatus: 'wechat_logged_in',
    profileStatus: 'ready',
    wechatBound: true,
    phoneBound: false,
    initialized: true,
    lastLoginAt: now,
  },
};
