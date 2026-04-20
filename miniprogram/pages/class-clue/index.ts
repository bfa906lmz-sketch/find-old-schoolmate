import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { authService, classService, joinRequestService, regionService, schoolService, userService } from '../../services/index';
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
    currentRequestText: '',
    joinButtonText: '申请加入班级',
    joinDisabled: false,
    joinHint: '',
  },

  async onShow() {
    const state = appStore.getState();
    const [classGroup, school, trail, identity, queue] = await Promise.all([
      classService.getById(state.selectedClassId),
      schoolService.getById(state.selectedSchoolId),
      regionService.getRegionTrail(state.selectedRegionId),
      authService.getCurrentIdentity(),
      joinRequestService.listByClass(state.selectedClassId),
    ]);
    let members: Array<{ user: { realName: string } }> = [];
    if (identity.isClassMember) {
      try {
        members = await userService.listClassMembers(state.selectedClassId);
      } catch (error) {
        members = [];
      }
    }
    const myRequest = queue.items.find((item) => item.applicantId === state.currentUserId);
    const isClassMember = identity.isClassMember && classGroup.status === 'active';
    const hasPendingRequest = !!myRequest && ['pending', 'cooldown'].includes(myRequest.status);
    const joinClosedByPending = classGroup.status === 'pending_activation';

    this.setData({
      className: classGroup.displayName,
      schoolName: school.schoolName,
      regionLabel: trail.map((item) => item.name).join(' / '),
      statusText: classStatusLabel(classGroup.status),
      verifiedMemberCount: classGroup.verifiedMemberCount,
      memoryHints: classGroup.memoryHints,
      maskedMembers: members.map((item) => maskName(item.user.realName)),
      roleText: `${roleLabel(state.actingRole)} / 实际 ${identity.actualRoles.map((item) => roleLabel(item)).join('、')}`,
      canEnterInner: isClassMember,
      isPending: classGroup.status === 'pending_activation',
      currentRequestText: myRequest
        ? `你已在 ${myRequest.createdAt} 提交申请，当前状态 ${myRequest.status}。`
        : isClassMember
          ? '当前用户已通过认证，可直接进入班级内部页。'
          : joinClosedByPending
            ? '该班级仍在待激活阶段，当前只可浏览公开线索，正式入班申请将在激活后开放。'
            : '当前用户尚未拥有该班级身份，可先凭公开线索判断后再提交申请。',
      joinButtonText: isClassMember
        ? '已是班级成员'
        : hasPendingRequest
          ? '申请审核中'
          : joinClosedByPending
            ? '待激活后开放申请'
            : '申请加入班级',
      joinDisabled: isClassMember || hasPendingRequest || joinClosedByPending,
      joinHint: joinClosedByPending ? '班级需先完成双创始人激活，游客当前只能看公开线索。' : '',
    });
  },

  handleJoinApply() {
    if (this.data.joinDisabled) {
      wx.showToast({ title: this.data.joinButtonText, icon: 'none' });
      return;
    }
    wx.navigateTo({ url: ROUTES.joinApply });
  },

  handleOpenPending() {
    wx.navigateTo({ url: ROUTES.classPending });
  },

  handleEnterInner() {
    wx.navigateTo({ url: ROUTES.classHome });
  },

  handleCreateClass() {
    appStore.setClass('');
    wx.navigateTo({ url: ROUTES.schoolTerm });
  },

  handleFeedback() {
    wx.navigateTo({ url: ROUTES.feedback });
  },
});
