import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, regionService, schoolService, userService } from '../../services/index';
import { classStatusLabel, roleLabel } from '../../utils/format';
import { maskName } from '../../utils/privacy';

Page({
  data: {
    className: '',
    schoolName: '',
    regionLabel: '',
    statusText: '',
    verifiedMemberCount: 0,
    memoryHints: [] as string[],
    maskedMembers: [] as string[],
    roleText: '',
    canEnterInner: false,
    isPending: false,
  },

  async onShow() {
    const state = appStore.getState();
    const [classGroup, school, trail, members] = await Promise.all([
      classService.getById(state.selectedClassId),
      schoolService.getById(state.selectedSchoolId),
      regionService.getRegionTrail(state.selectedRegionId),
      userService.listClassMembers(state.selectedClassId),
    ]);
    this.setData({
      className: classGroup.displayName,
      schoolName: school.schoolName,
      regionLabel: trail.map((item) => item.name).join(' / '),
      statusText: classStatusLabel(classGroup.status),
      verifiedMemberCount: classGroup.verifiedMemberCount,
      memoryHints: classGroup.memoryHints,
      maskedMembers: members.map((item) => maskName(item.user.realName)),
      roleText: roleLabel(state.actingRole),
      canEnterInner: ['member', 'founder', 'reviewer'].includes(state.actingRole) && classGroup.status === 'active',
      isPending: classGroup.status === 'pending_activation',
    });
  },

  handleJoinApply() {
    wx.navigateTo({ url: ROUTES.joinApply });
  },

  handleOpenPending() {
    wx.navigateTo({ url: ROUTES.classPending });
  },

  handleEnterInner() {
    wx.navigateTo({ url: ROUTES.classHome });
  },

  handleCreateClass() {
    wx.navigateTo({ url: ROUTES.classCreate });
  },

  handleFeedback() {
    wx.navigateTo({ url: ROUTES.feedback });
  },
});
