import { roleOptions } from '../../constants/options';
import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { authService, classService, notificationService, regionService, schoolService, userService } from '../../services/index';
import { roleLabel } from '../../utils/format';
import { privacySummary } from '../../utils/privacy';

const quickEntries = [
  { title: '地域选择', desc: '省 / 市 / 区县三级选择', route: ROUTES.regionPicker },
  { title: '学校搜索', desc: '模糊搜索学校与班级索引', route: ROUTES.schoolSearch },
  { title: '创建学校词条', desc: 'AI 校验 + 官方复核占位', route: ROUTES.schoolCreate },
  { title: '班级公开线索', desc: '游客可浏览的公开页', route: ROUTES.classClue },
  { title: '创建班级', desc: '重复拦截 + 待激活', route: ROUTES.classCreate },
  { title: '班级待激活', desc: '双创始人激活机制', route: ROUTES.classPending },
  { title: '创始人邀请', desc: '邀请第二创始人确认', route: ROUTES.founderInvite },
  { title: '入班申请', desc: '提交关系说明和材料', route: ROUTES.joinApply },
  { title: '审核队列', desc: '双审核 + 留痕', route: ROUTES.reviewQueue },
  { title: '班级内部页', desc: '成员 / 留言 / 联系入口', route: ROUTES.classHome },
  { title: '成员列表', desc: '实名展示与隐私控制', route: ROUTES.memberList },
  { title: '联系申请', desc: '默认不摊开联系方式', route: ROUTES.contactApply },
  { title: '留言板', desc: '协作型留言，不做社区', route: ROUTES.messageBoard },
  { title: '跨班找人', desc: '仅认证成员可用', route: ROUTES.crossClassSearch },
  { title: '可联系旧识', desc: '只展示开放接收的人', route: ROUTES.reachableAlumni },
  { title: '通知', desc: '审核 / 激活 / 联系消息', route: ROUTES.notifications, tab: true },
  { title: '我的', desc: '身份与隐私设置入口', route: ROUTES.profile, tab: true },
  { title: '权限设置', desc: '审核开关与跨班范围', route: ROUTES.permissionSettings },
  { title: '误建反馈', desc: '学校 / 班级纠错入口', route: ROUTES.feedback },
];

function withFallback<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return promise.catch((error) => {
    console.warn('home onShow fallback:', error);
    return fallback;
  });
}

Page({
  data: {
    roleOptions: roleOptions.map((item) => item.label),
    roleIndex: 0,
    roleDesc: '',
    userOptions: [] as string[],
    userIndex: 0,
    regionLabel: '',
    schoolName: '',
    className: '',
    privacyText: '',
    userName: '',
    unreadCount: 0,
    quickEntries,
    constraints: [
      '游客只能看公开线索，不看完整花名册和联系方式',
      '班级必须双创始人激活，后续入班需两位有效审核人同意',
      '跨班找人仅面向已认证成员，默认附带“非本班级成员”标签',
      '误建 / 重复仅允许反馈官方处理，用户侧不做直接合并',
    ],
  },

  async onShow() {
    const state = appStore.getState();
    const [user, mockUsers, trail, school, classGroup, notificationList] = await Promise.all([
      withFallback(userService.getCurrentUser(), {
        id: state.currentUserId,
        realName: '当前用户',
        nickname: '当前用户',
        avatar: '',
        wechatBound: false,
        phoneBound: false,
        profileInitialized: false,
        intro: '',
        lastActiveAt: '',
        classIds: [],
        privacy: {
          showAvatar: true,
          showContact: false,
          crossClassScope: 'closed',
          reviewerAvailable: false,
        },
      }),
      withFallback(userService.listMockUsers(), []),
      withFallback(regionService.getRegionTrail(state.selectedRegionId), []),
      withFallback(schoolService.getById(state.selectedSchoolId), undefined),
      withFallback(classService.getById(state.selectedClassId), undefined),
      withFallback(notificationService.list(), []),
    ]);
    const roleIndex = roleOptions.findIndex((item) => item.value === state.actingRole);
    const safeRoleIndex = roleIndex < 0 ? 0 : roleIndex;
    const userIndex = mockUsers.findIndex((item) => item.id === state.currentUserId);
    const safeUserIndex = userIndex < 0 ? 0 : userIndex;

    this.setData({
      roleIndex: safeRoleIndex,
      roleDesc: `${roleLabel(state.actingRole)} · ${roleOptions[safeRoleIndex].desc}`,
      userOptions: mockUsers.map((item) => `${item.realName} · ${item.intro || '当前 mock 用户'}`),
      userIndex: safeUserIndex,
      regionLabel: trail.length ? trail.map((item) => item.name).join(' / ') : '未选择地域',
      schoolName: school?.schoolName || '未选择学校',
      className: classGroup?.displayName || '未选择班级',
      privacyText: privacySummary(user.privacy),
      userName: user.realName,
      unreadCount: notificationList.filter((item) => !item.read).length,
    });
  },

  handleRoleChange(event: any) {
    const roleIndex = Number(event.detail.value);
    const option = roleOptions[roleIndex];
    appStore.setRole(option.value);
    this.setData({
      roleIndex,
      roleDesc: `${roleLabel(option.value)} · ${option.desc}`,
    });
  },

  async handleUserChange(event: any) {
    const state = appStore.getState();
    const userIndex = Number(event.detail.value);
    const mockUsers = await userService.listMockUsers();
    const nextUser = mockUsers[userIndex];
    if (!nextUser) {
      return;
    }

    appStore.setCurrentUser(nextUser.id);
    const classGroup = state.selectedClassId ? await classService.getById(state.selectedClassId) : undefined;
    const nextRole = !state.selectedClassId || !nextUser.classIds.includes(state.selectedClassId)
      ? 'guest'
      : classGroup?.founderIds.includes(nextUser.id)
        ? 'founder'
        : classGroup?.reviewerIds.includes(nextUser.id)
          ? 'reviewer'
          : 'member';
    appStore.setRole(nextRole);
    await authService.getSession();
    this.onShow();
  },

  handleNavigate(event: any) {
    const { route, tab } = event.currentTarget.dataset;
    if (tab) {
      wx.switchTab({ url: route });
      return;
    }
    wx.navigateTo({ url: route });
  },
});
