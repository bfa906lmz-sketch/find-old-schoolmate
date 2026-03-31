import { appStore } from '../../stores/app-store';
import { classService, governanceService, joinRequestService, userService } from '../../services/index';

Page({
  data: {
    className: '',
    actingRole: '',
    canReview: false,
    requests: [] as any[],
    auditLogs: [] as any[],
  },

  async onShow() {
    const state = appStore.getState();
    const [classGroup, requests, auditLogs] = await Promise.all([
      classService.getById(state.selectedClassId),
      joinRequestService.listByClass(state.selectedClassId),
      governanceService.listAuditLogs(state.selectedClassId),
    ]);
    const currentUser = await userService.getCurrentUser();
    this.setData({
      className: classGroup.displayName,
      actingRole: state.actingRole,
      canReview: ['founder', 'reviewer'].includes(state.actingRole) && currentUser.privacy.reviewerAvailable,
      requests,
      auditLogs,
    });
  },

  async handleDecision(event: any) {
    const { requestId, decision } = event.currentTarget.dataset;
    await joinRequestService.review(requestId, decision);
    wx.showToast({ title: decision === 'approve' ? '已通过' : '已驳回', icon: 'success' });
    this.onShow();
  },
});
