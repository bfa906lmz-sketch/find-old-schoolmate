import { notificationService } from '../../services/index';

const categoryLabelMap = {
  activation: '激活',
  review: '审核',
  contact: '联系',
  system: '系统',
} as const;

Page({
  data: {
    items: [] as any[],
    unreadCount: 0,
  },

  async onShow() {
    const items = await notificationService.list();
    const normalizedItems = items.map((item) => ({
      ...item,
      categoryLabel: categoryLabelMap[item.category] || item.category,
    }));
    this.setData({
      items: normalizedItems,
      unreadCount: normalizedItems.filter((item) => !item.read).length,
    });
  },

  async handleOpenNotification(event: any) {
    const { id, read } = event.currentTarget.dataset;
    if (!id || read) {
      return;
    }

    try {
      await notificationService.markRead(String(id));
      const items = this.data.items.map((item: any) => (item.id === id ? { ...item, read: true } : item));
      this.setData({
        items,
        unreadCount: items.filter((item: any) => !item.read).length,
      });
    } catch (error: any) {
      wx.showToast({ title: error?.message || '通知状态更新失败', icon: 'none' });
    }
  },
});
