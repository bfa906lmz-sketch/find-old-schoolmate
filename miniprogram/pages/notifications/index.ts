import { notificationService } from '../../services/index';

Page({
  data: {
    items: [] as any[],
  },

  async onShow() {
    const items = await notificationService.list();
    this.setData({ items });
  },
});
