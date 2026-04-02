import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { authService, messageBoardService, userService } from '../../services/index';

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
    const identity = await authService.getCurrentIdentity();
    if (!identity.isClassMember) {
      wx.showToast({ title: '仅已认证成员可进入', icon: 'none' });
      wx.redirectTo({ url: ROUTES.classClue });
      return;
    }

    const [posts] = await Promise.all([
      messageBoardService.list(state.selectedClassId),
    ]);
    const enrichedPosts = await Promise.all(
      posts.map(async (item) => {
        const author = await userService.getById(item.authorId);
        return {
          ...item,
          authorName: author?.realName || '班级成员',
          canDelete: item.authorId === state.currentUserId || identity.isFounder || identity.isReviewer,
        };
      }),
    );
    this.setData({
      posts: enrichedPosts,
      canAnnounce: identity.isFounder || identity.isReviewer,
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

  async handleDelete(event: any) {
    const postId = event.currentTarget.dataset.postId;
    try {
      await messageBoardService.remove(postId);
      wx.showToast({ title: '已删除', icon: 'success' });
      this.onShow();
    } catch (error: any) {
      wx.showToast({ title: error?.message || '删除失败', icon: 'none' });
    }
  },
});
