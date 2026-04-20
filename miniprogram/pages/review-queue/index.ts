import { appStore } from '../../stores/app-store';
import { authService, classService, governanceService, joinRequestService, userService } from '../../services/index';
import { roleLabel } from '../../utils/format';

Page({
  data: {
    className: '',
    actingRole: '',
    canReview: false,
    canTriggerReminder: false,
    requests: [] as any[],
    rules: [] as string[],
    auditLogs: [] as any[],
    reviewerRoster: [] as any[],
    backfillCandidates: [] as any[],
    reminderText: '',
    needsBackfill: false,
  },

  async onShow() {
    const state = appStore.getState();
    const [classGroup, queue, auditLogs, identity] = await Promise.all([
      classService.getById(state.selectedClassId),
      joinRequestService.listByClass(state.selectedClassId),
      governanceService.listAuditLogs(state.selectedClassId),
      authService.getCurrentIdentity(),
    ]);
    if (!identity.isClassMember) {
      wx.showToast({ title: identity.classIsActive ? '仅已认证成员可查看审核队列' : '班级尚未激活', icon: 'none' });
      return;
    }
    const members = await userService.listClassMembers(state.selectedClassId);
    const reviewerRecords = await Promise.all(classGroup.reviewerIds.map((reviewerId) => userService.getById(reviewerId)));
    const reviewerRoster = reviewerRecords
      .filter((reviewer): reviewer is NonNullable<typeof reviewer> => !!reviewer)
      .map((reviewer) => ({
        id: reviewer.id,
        name: reviewer.realName,
        available: reviewer.privacy.reviewerAvailable,
        lastActiveAt: reviewer.lastActiveAt,
      }));
    const activeReviewerNames = reviewerRoster.filter((item) => item.available).map((item) => item.name);
    const pendingCount = queue.items.filter((item) => item.status === 'pending').length;
    const needsBackfill = activeReviewerNames.length < 2;
    const backfillCandidates = members
      .filter((item) => !classGroup.reviewerIds.includes(item.user.id))
      .map((item) => ({
        id: item.user.id,
        name: item.user.realName,
        role: roleLabel(item.membership.role),
        intro: item.user.intro,
      }));
    this.setData({
      className: classGroup.displayName,
      actingRole: `${roleLabel(state.actingRole)} / 实际 ${identity.actualRoles.map((item) => roleLabel(item)).join('、')}`,
      canReview: identity.canReview,
      canTriggerReminder: identity.isFounder || identity.isReviewer,
      requests: queue.items,
      rules: queue.rules,
      auditLogs,
      reviewerRoster,
      backfillCandidates,
      needsBackfill,
      reminderText: pendingCount
        ? needsBackfill
          ? `当前仅有 ${activeReviewerNames.length} 位有效审核人，建议先补位或恢复审核职责，再处理 ${pendingCount} 条待审核申请。`
          : `当前有 ${pendingCount} 条待审核申请，建议优先提醒 ${activeReviewerNames.join('、')}。`
        : '当前队列为空，仍需维持至少两位有效审核人以避免后续审核断档。',
    });
  },

  async handleDecision(event: any) {
    const { requestId, decision } = event.currentTarget.dataset;
    try {
      await joinRequestService.review(requestId, decision);
      wx.showToast({ title: decision === 'approve' ? '已通过' : '已驳回', icon: 'success' });
      this.onShow();
    } catch (error: any) {
      wx.showToast({ title: error?.message || '处理失败', icon: 'none' });
    }
  },

  async handleRemind() {
    try {
      const result = await joinRequestService.remind(appStore.getState().selectedClassId);
      wx.showToast({ title: result.message, icon: 'none' });
      this.onShow();
    } catch (error: any) {
      wx.showToast({ title: error?.message || '提醒失败', icon: 'none' });
    }
  },

  async handleBackfill(event: any) {
    const userId = event.currentTarget.dataset.userId;
    try {
      await classService.promoteReviewer(appStore.getState().selectedClassId, userId);
      wx.showToast({ title: '补位成功', icon: 'success' });
      this.onShow();
    } catch (error: any) {
      wx.showToast({ title: error?.message || '补位失败', icon: 'none' });
    }
  },

  handleNavigate(event: any) {
    const route = event.currentTarget.dataset.route;
    wx.navigateTo({ url: route });
  },

  handleOpenQueueRules() {
    wx.showModal({
      title: '审核规则',
      content: this.data.rules.join('\n'),
      showCancel: false,
    });
  },
});
