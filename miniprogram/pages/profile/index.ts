import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { authService, classService, schoolService, userService } from '../../services/index';
import { privacySummary } from '../../utils/privacy';
import { roleLabel } from '../../utils/format';

Page({
  data: {
    userId: '',
    userName: '未登录',
    intro: '先完成微信登录，再继续绑定手机号和初始化档案。',
    actingRole: '',
    schoolName: '未选择',
    className: '未选择',
    privacyText: '未初始化',
    sessionText: '未登录',
    identityText: '未读取',
    phoneInput: '13800138000',
    realNameInput: '',
    nicknameInput: '',
    introInput: '',
    links: [
      { title: '我的班级', route: ROUTES.classHome },
      { title: '权限设置', route: ROUTES.permissionSettings },
      { title: '误建反馈', route: ROUTES.feedback },
      { title: '审核队列', route: ROUTES.reviewQueue },
    ],
  },

  async onShow() {
    await this.refreshProfileView();
  },

  async refreshProfileView() {
    const state = appStore.getState();
    const session = await authService.getSession();

    if (session.loginStatus === 'anonymous') {
      this.setData({
        userId: '',
        userName: '未登录',
        intro: '先完成微信登录，再继续绑定手机号和初始化档案。',
        actingRole: roleLabel(state.actingRole),
        schoolName: '未选择',
        className: '未选择',
        privacyText: '未初始化',
        sessionText: `登录状态：${session.loginStatus} / 档案状态：${session.profileStatus}`,
        identityText: '未读取',
      });
      return;
    }

    const [user, identity, school, classGroup] = await Promise.all([
      userService.getCurrentUser(),
      authService.getCurrentIdentity(),
      state.selectedSchoolId ? schoolService.getById(state.selectedSchoolId) : Promise.resolve(undefined),
      state.selectedClassId ? classService.getById(state.selectedClassId) : Promise.resolve(undefined),
    ]);

    this.setData({
      userId: user.id,
      userName: user.realName,
      intro: user.intro,
      actingRole: roleLabel(state.actingRole),
      schoolName: school?.schoolName || '未选择',
      className: classGroup?.displayName || '未选择',
      privacyText: privacySummary(user.privacy),
      sessionText: `登录状态：${session.loginStatus} / 档案状态：${session.profileStatus}`,
      identityText: `当前身份 ${roleLabel(identity.actingRole)} / 真实权限 ${identity.actualRoles.map((role: string) => roleLabel(role as any)).join(' / ')}`,
      realNameInput: user.realName || '',
      nicknameInput: user.nickname || '',
      introInput: user.intro || '',
    });
  },

  handlePhoneInput(event: any) {
    this.setData({ phoneInput: event.detail.value });
  },

  handleRealNameInput(event: any) {
    this.setData({ realNameInput: event.detail.value });
  },

  handleNicknameInput(event: any) {
    this.setData({ nicknameInput: event.detail.value });
  },

  handleIntroInput(event: any) {
    this.setData({ introInput: event.detail.value });
  },

  async handleWechatLogin() {
    await authService.loginWithWechat();
    await this.refreshProfileView();
  },

  async handleBindPhone() {
    await authService.bindPhoneNumber(this.data.phoneInput);
    await this.refreshProfileView();
  },

  async handleInitializeProfile() {
    await authService.initializeProfile({
      realName: this.data.realNameInput,
      nickname: this.data.nicknameInput,
      intro: this.data.introInput,
    });
    await this.refreshProfileView();
  },

  async handleRefreshIdentity() {
    await this.refreshProfileView();
  },

  handleNavigate(event: any) {
    const route = event.currentTarget.dataset.route;
    wx.navigateTo({ url: route });
  },

  handleOpenHome() {
    wx.switchTab({ url: ROUTES.home });
  },

  handleOpenNotifications() {
    wx.switchTab({ url: ROUTES.notifications });
  },

  handleCopyUserId() {
    if (!this.data.userId) {
      wx.showToast({ title: '当前暂无可复制的用户ID', icon: 'none' });
      return;
    }
    wx.setClipboardData({
      data: this.data.userId,
      success: () => {
        wx.showToast({ title: '用户ID已复制', icon: 'success' });
      },
    });
  },
});
