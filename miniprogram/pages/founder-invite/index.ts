import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, founderInviteService } from '../../services/index';

Page({
  data: {
    className: '',
    inviteeName: '',
    inviteeNote: '',
    invites: [] as any[],
  },

  async onShow() {
    const classId = appStore.getState().selectedClassId;
    const [classGroup, invites] = await Promise.all([
      classService.getById(classId),
      founderInviteService.listByClass(classId),
    ]);
    this.setData({
      className: classGroup.displayName,
      invites,
    });
  },

  handleNameInput(event: any) {
    this.setData({ inviteeName: event.detail.value });
  },

  handleNoteInput(event: any) {
    this.setData({ inviteeNote: event.detail.value });
  },

  async handleSubmit() {
    if (!this.data.inviteeName.trim()) {
      wx.showToast({ title: '请填写被邀请人', icon: 'none' });
      return;
    }
    await founderInviteService.create({
      classId: appStore.getState().selectedClassId,
      inviteeName: this.data.inviteeName.trim(),
      inviteeNote: this.data.inviteeNote.trim(),
    });
    wx.showToast({ title: '邀请已发送', icon: 'success' });
    this.setData({ inviteeName: '', inviteeNote: '' });
    this.onShow();
  },

  async handleAccept(event: any) {
    const inviteId = event.currentTarget.dataset.inviteId;
    await founderInviteService.accept(inviteId);
    wx.showToast({ title: '已模拟确认', icon: 'success' });
    this.onShow();
  },

  handleOpenPending() {
    wx.redirectTo({ url: ROUTES.classPending });
  },
});
