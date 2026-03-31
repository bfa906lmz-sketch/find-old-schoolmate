import { ROUTES } from '../../constants/routes';
import { crossClassService } from '../../services/index';

Page({
  data: {
    leads: [] as any[],
  },

  async onShow() {
    const leads = await crossClassService.listReachable();
    this.setData({ leads });
  },

  handleContact(event: any) {
    const userId = event.currentTarget.dataset.userId;
    wx.navigateTo({ url: `${ROUTES.contactApply}?userId=${userId}&type=cross_class` });
  },
});
