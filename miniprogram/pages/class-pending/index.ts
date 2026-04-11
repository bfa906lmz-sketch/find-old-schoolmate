import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, founderInviteService, regionService, schoolService, userService } from '../../services/index';

Page({
  data: {
    className: '未选择班级',
    schoolName: '未选择学校',
    regionLabel: '未选择地域',
    currentUserId: '',
    founderCount: 0,
    inviteCount: 0,
    acceptedInviteCount: 0,
    status: 'pending_activation',
    canInvite: false,
    canActivate: false,
    hasPendingFounderInvite: false,
    hasClass: false,
    tips: [] as string[],
    rules: [
      '第一个创建者创建后，班级进入待激活状态',
      '至少再有 1 位可信联合创始人确认，班级才正式激活',
      '激活门槛是至少 2 位创始人，不限制后续继续邀请更多联合创始人',
      '激活后才开放正式入班审核流',
    ],
  },

  async onShow() {
    const state = appStore.getState();
    const { selectedClassId, selectedSchoolId, selectedRegionId } = state;

    if (!selectedClassId) {
      this.setData({
        className: '未选择班级',
        schoolName: selectedSchoolId ? '请先创建或选择班级' : '未选择学校',
        regionLabel: selectedRegionId ? '当前上下文缺少班级' : '未选择地域',
        founderCount: 0,
        inviteCount: 0,
        acceptedInviteCount: 0,
        status: 'pending_activation',
        canInvite: false,
        canActivate: false,
        hasPendingFounderInvite: false,
        hasClass: false,
        tips: ['请先从学校搜索页或创建班级页进入具体班级。'],
      });
      return;
    }

    const [classGroup, invites, school, trail, currentUser] = await Promise.all([
      classService.getById(selectedClassId),
      founderInviteService.listByClass(selectedClassId),
      schoolService.getById(selectedSchoolId),
      regionService.getRegionTrail(selectedRegionId),
      userService.getCurrentUser(),
    ]);
    const currentUserId = currentUser.id;
    const acceptedInviteCount = invites.filter((item) => item.status === 'accepted').length;
    const hasPendingFounderInvite = invites.some((item) => item.status === 'pending' && item.inviteeUserId === currentUserId);
    const canInvite = classGroup.status !== 'active' && classGroup.founderIds.includes(currentUserId);
    const canActivate = classGroup.status !== 'active' && classGroup.createdBy === currentUserId && classGroup.founderIds.length >= 2;
    const tips = classGroup.status === 'active'
      ? ['班级已满足至少 2 位创始人确认，可继续进入班级内部页。']
      : hasPendingFounderInvite
        ? ['你已收到联合创始人邀请，可进入邀请页明确同意。']
      : canActivate
        ? ['当前创始人已达到激活门槛，作为首创始人，你现在可以选择是否正式激活班级。']
      : canInvite
        ? ['你当前是该班创始人，可继续邀请可信同班成员；达到 2 位创始人后由首创始人决定是否激活。']
        : ['你当前不是该班创始人，可先查看公开线索或等待现有创始人继续推进。'];

    this.setData({
      className: classGroup.displayName,
      schoolName: school?.schoolName || '未选择学校',
      regionLabel: trail.length ? trail.map((item) => item.name).join(' / ') : '未选择地域',
      currentUserId,
      founderCount: classGroup.founderIds.length,
      inviteCount: invites.length,
      acceptedInviteCount,
      status: classGroup.status,
      canInvite,
      canActivate,
      hasPendingFounderInvite,
      hasClass: true,
      tips,
    });
  },

  async handleActivate() {
    const classId = appStore.getState().selectedClassId;
    if (!classId || !this.data.canActivate) {
      wx.showToast({ title: '当前不可激活', icon: 'none' });
      return;
    }
    try {
      await classService.activate(classId);
      wx.showToast({ title: '班级已激活', icon: 'success' });
      await this.onShow();
    } catch (error: any) {
      wx.showToast({ title: error?.message || '激活失败', icon: 'none' });
    }
  },

  handleInviteFounder() {
    wx.navigateTo({ url: ROUTES.founderInvite });
  },

  handleViewInner() {
    wx.navigateTo({ url: ROUTES.classHome });
  },

  handleViewClue() {
    wx.navigateTo({ url: ROUTES.classClue });
  },

  handleCreateClass() {
    wx.navigateTo({ url: ROUTES.classCreate });
  },
});
