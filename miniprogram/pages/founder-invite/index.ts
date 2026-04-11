import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, founderInviteService, userService } from '../../services/index';

Page({
  data: {
    className: '未选择班级',
    currentUserId: '',
    inviteeUserId: '',
    inviteeNote: '',
    invites: [] as any[],
    status: 'pending_activation',
    founderCount: 0,
    requiredFounderCount: 2,
    hasClass: false,
    canEdit: false,
    hasPendingInviteForMe: false,
  },

  async onShow() {
    const state = appStore.getState();
    const { selectedClassId } = state;

    if (!selectedClassId) {
      this.setData({
        className: '未选择班级',
        invites: [],
        status: 'pending_activation',
        hasClass: false,
        canEdit: false,
        hasPendingInviteForMe: false,
      });
      return;
    }

    const [classGroup, invites, currentUser] = await Promise.all([
      classService.getById(selectedClassId),
      founderInviteService.listByClass(selectedClassId),
      userService.getCurrentUser(),
    ]);
    const currentUserId = currentUser.id;
    const normalizedInvites = invites.map((item) => ({
      ...item,
      isPendingForMe: item.status === 'pending' && item.inviteeUserId === currentUserId,
    }));
    this.setData({
      className: classGroup.displayName,
      currentUserId,
      invites: normalizedInvites,
      status: classGroup.status,
      founderCount: classGroup.founderIds.length,
      requiredFounderCount: 2,
      hasClass: true,
      canEdit: classGroup.status !== 'active' && classGroup.founderIds.includes(currentUserId),
      hasPendingInviteForMe: normalizedInvites.some((item) => item.isPendingForMe),
    });
  },

  handleUserIdInput(event: any) {
    this.setData({ inviteeUserId: event.detail.value });
  },

  handleNoteInput(event: any) {
    this.setData({ inviteeNote: event.detail.value });
  },

  async handleSubmit() {
    if (!this.data.canEdit) {
      wx.showToast({ title: '当前状态不可再发邀请', icon: 'none' });
      return;
    }
    if (!String(this.data.inviteeUserId || '').trim()) {
      wx.showToast({ title: '请填写对方用户ID', icon: 'none' });
      return;
    }
    try {
      await founderInviteService.create({
        classId: appStore.getState().selectedClassId,
        inviteeUserId: this.data.inviteeUserId.trim(),
        inviteeNote: this.data.inviteeNote.trim(),
      });
      wx.showToast({ title: '邀请已发送', icon: 'success' });
      this.setData({ inviteeUserId: '', inviteeNote: '' });
      this.onShow();
    } catch (error: any) {
      wx.showToast({ title: error?.message || '发送邀请失败', icon: 'none' });
    }
  },

  async handleAccept(event: any) {
    const inviteId = event.currentTarget.dataset.inviteId;
    try {
      await founderInviteService.accept(inviteId);
      wx.showToast({ title: '已同意邀请，等待首创始人决定是否激活', icon: 'success' });
      await this.onShow();
    } catch (error: any) {
      wx.showToast({ title: error?.message || '确认失败', icon: 'none' });
    }
  },

  handleOpenPending() {
    wx.redirectTo({ url: ROUTES.classPending });
  },

  handleOpenInner() {
    wx.redirectTo({ url: ROUTES.classHome });
  },
});
