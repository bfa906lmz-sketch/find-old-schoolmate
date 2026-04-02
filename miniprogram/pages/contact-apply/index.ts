import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { authService, classService, contactService, userService } from '../../services/index';
import { roleLabel } from '../../utils/format';

Page({
  data: {
    targetUserId: 'u-zhangqiang',
    requestType: 'cross_class',
    targetName: '',
    className: '未选择班级',
    relationDesc: '',
    submitted: false,
    canSubmit: false,
    requestHint: '',
    sourceIdentityText: '',
  },

  async onLoad(query: Record<string, string>) {
    const targetUserId = query.userId || 'u-zhangqiang';
    const requestType = query.type || 'cross_class';
    this.setData({ targetUserId, requestType });
  },

  async onShow() {
    const state = appStore.getState();
    const identity = await authService.getCurrentIdentity();
    const [targetUser, classGroup, contactRequests] = await Promise.all([
      userService.getById(this.data.targetUserId),
      classService.getById(state.selectedClassId),
      contactService.list(),
    ]);
    const existingRequest = contactRequests.find(
      (item) =>
        item.fromUserId === state.currentUserId &&
        item.toUserId === this.data.targetUserId &&
        item.sourceClassId === state.selectedClassId &&
        item.requestType === this.data.requestType,
    );
    const canUseCrossClass = this.data.requestType === 'cross_class' ? identity.canUseCrossClass && identity.isClassMember : identity.isClassMember;
    const canSubmit = Boolean(targetUser) && targetUser.id !== state.currentUserId && canUseCrossClass && !existingRequest;

    this.setData({
      targetName: targetUser?.realName || '目标用户',
      className: classGroup?.displayName || '未选择班级',
      submitted: Boolean(existingRequest),
      canSubmit,
      requestHint: existingRequest
        ? `你已发起过${this.data.requestType === 'cross_class' ? '跨班' : '本班'}联系申请，当前状态 ${existingRequest.status}。`
        : canSubmit
          ? '系统会附带你的当前认证身份和来源班级，不默认公开联系方式。'
          : targetUser?.id === state.currentUserId
            ? '不能给自己发起联系申请。'
            : '当前身份或上下文不满足发起联系申请条件。',
      sourceIdentityText: `${roleLabel(state.actingRole)} · 来源班级 ${classGroup?.displayName || '未选择班级'}`,
    });
  },

  handleInput(event: any) {
    this.setData({ relationDesc: event.detail.value });
  },

  async handleSubmit() {
    if (!this.data.canSubmit) {
      wx.showToast({ title: this.data.requestHint || '当前不可提交', icon: 'none' });
      return;
    }
    if (!this.data.relationDesc.trim()) {
      wx.showToast({ title: '请填写联系说明', icon: 'none' });
      return;
    }
    try {
      await contactService.submit({
        toUserId: this.data.targetUserId,
        sourceClassId: appStore.getState().selectedClassId,
        relationDesc: this.data.relationDesc.trim(),
        requestType: this.data.requestType as 'same_class' | 'cross_class',
      });
      this.setData({ submitted: true, canSubmit: false, relationDesc: '', requestHint: '联系申请已进入待处理队列。' });
      wx.showToast({ title: '联系申请已发送', icon: 'success' });
    } catch (error: any) {
      wx.showToast({ title: error?.message || '发送失败', icon: 'none' });
    }
  },

  handleBackToSearch() {
    wx.navigateBack({ delta: 1 });
  },

  handleOpenReachable() {
    wx.navigateTo({ url: ROUTES.reachableAlumni });
  },
});
