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
});
