import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, founderInviteService, userService } from '../../services/index';

Page({
  data: {
    className: '未选择班级',
    currentUserId: '',
    currentUserName: '',
    inviteePhone: '',
    inviteeName: '',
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
    const currentUserName = currentUser.realName;
    const normalizedInvites = invites.map((item) => ({
      ...item,
      isPendingForMe:
        item.status === 'pending' && (item.inviteeUserId === currentUserId || (!item.inviteeUserId && item.inviteeName === currentUserName)),
    }));
    this.setData({
      className: classGroup.displayName,
      currentUserId,
      currentUserName,
      invites: normalizedInvites,
      status: classGroup.status,
      founderCount: classGroup.founderIds.length,
      requiredFounderCount: 2,
      hasClass: true,
      canEdit: classGroup.status !== 'active' && classGroup.founderIds.includes(currentUserId),
      hasPendingInviteForMe: normalizedInvites.some((item) => item.isPendingForMe),
    });
  },

  handlePhoneInput(event: any) {
    this.setData({ inviteePhone: event.detail.value });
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
    if (!String(this.data.inviteePhone || '').trim()) {
      wx.showToast({ title: '请填写对方测试手机号', icon: 'none' });
      return;
    }
    try {
      await founderInviteService.create({
        classId: appStore.getState().selectedClassId,
        inviteePhone: this.data.inviteePhone.trim(),
        inviteeName: this.data.inviteeName.trim(),
        inviteeNote: this.data.inviteeNote.trim(),
      });
      wx.showToast({ title: '邀请已发送', icon: 'success' });
      this.setData({ inviteePhone: '', inviteeName: '', inviteeNote: '' });
      this.onShow();
    } catch (error: any) {
      wx.showToast({ title: error?.message || '发送邀请失败', icon: 'none' });
    }
  },

  async handleAccept(event: any) {
    const inviteId = event.currentTarget.dataset.inviteId;
    try {
      await founderInviteService.accept(inviteId);
      wx.showToast({ title: '已确认，班级状态已更新', icon: 'success' });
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
