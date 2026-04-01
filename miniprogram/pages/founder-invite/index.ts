import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, founderInviteService } from '../../services/index';

Page({
  data: {
    className: '未选择班级',
    inviteeName: '',
    inviteeNote: '',
    invites: [] as any[],
    status: 'pending_activation',
    hasClass: false,
    canEdit: false,
  },

  async onShow() {
    const state = appStore.getState();
    const { selectedClassId, currentUserId } = state;

    if (!selectedClassId) {
      this.setData({
        className: '未选择班级',
        invites: [],
        status: 'pending_activation',
        hasClass: false,
        canEdit: false,
      });
      return;
    }

    const [classGroup, invites] = await Promise.all([
      classService.getById(selectedClassId),
      founderInviteService.listByClass(selectedClassId),
    ]);
    this.setData({
      className: classGroup.displayName,
      invites,
      status: classGroup.status,
      hasClass: true,
      canEdit: classGroup.status !== 'active' && classGroup.founderIds.includes(currentUserId),
    });
  },

  handleNameInput(event: any) {
    this.setData({ inviteeName: event.detail.value });
  },

  handleNoteInput(event: any) {
    this.setData({ inviteeNote: event.detail.value });
  },

  async handleSubmit() {
    if (!this.data.canEdit) {
      wx.showToast({ title: '当前状态不可再发邀请', icon: 'none' });
      return;
    }
    if (!this.data.inviteeName.trim()) {
      wx.showToast({ title: '请填写被邀请人', icon: 'none' });
      return;
    }
    try {
      await founderInviteService.create({
        classId: appStore.getState().selectedClassId,
        inviteeName: this.data.inviteeName.trim(),
        inviteeNote: this.data.inviteeNote.trim(),
      });
      wx.showToast({ title: '邀请已发送', icon: 'success' });
      this.setData({ inviteeName: '', inviteeNote: '' });
      this.onShow();
    } catch (error: any) {
      wx.showToast({ title: error?.message || '发送邀请失败', icon: 'none' });
    }
  },

  async handleAccept(event: any) {
    const inviteId = event.currentTarget.dataset.inviteId;
    await founderInviteService.accept(inviteId);
    wx.showToast({ title: '已模拟确认，班级状态已更新', icon: 'success' });
    await this.onShow();
  },

  handleOpenPending() {
    wx.redirectTo({ url: ROUTES.classPending });
  },

  handleOpenInner() {
    wx.redirectTo({ url: ROUTES.classHome });
  },
});
