import { ROUTES } from '../../constants/routes';
import { notificationService } from '../../services/index';

const categoryLabelMap = {
  activation: '激活',
  review: '审核',
  contact: '联系',
  system: '系统',
  class_group: '班级',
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
    const { id } = event.currentTarget.dataset;
    if (!id) {
      return;
    }

    wx.navigateTo({ url: `${ROUTES.notificationDetail}?id=${encodeURIComponent(String(id))}` });
  },
});
