import { appStore } from '../../stores/app-store';
import { messageBoardService, userService } from '../../services/index';

Page({
  data: {
    posts: [] as any[],
    content: '',
    typeIndex: 0,
    typeOptions: ['普通留言', '置顶公告'],
    canAnnounce: false,
  },

  async onShow() {
    const state = appStore.getState();
    const [posts, me] = await Promise.all([
      messageBoardService.list(state.selectedClassId),
      userService.getCurrentUser(),
    ]);
    this.setData({
      posts,
      canAnnounce: ['founder', 'reviewer'].includes(state.actingRole) && me.privacy.reviewerAvailable,
    });
  },

  handleInput(event: any) {
    this.setData({ content: event.detail.value });
  },

  handleTypeChange(event: any) {
    this.setData({ typeIndex: Number(event.detail.value) });
  },

  async handleSubmit() {
    if (!this.data.content.trim()) {
      wx.showToast({ title: '请填写留言内容', icon: 'none' });
      return;
    }
    const type = this.data.typeIndex === 1 && this.data.canAnnounce ? 'announcement' : 'post';
    await messageBoardService.create({
      classId: appStore.getState().selectedClassId,
      content: this.data.content.trim(),
      type,
    });
    this.setData({ content: '', typeIndex: 0 });
    wx.showToast({ title: '留言已发布', icon: 'success' });
    this.onShow();
  },
});
