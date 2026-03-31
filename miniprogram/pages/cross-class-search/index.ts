import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { crossClassService, schoolService } from '../../services/index';

Page({
  data: {
    keyword: '',
    schoolName: '',
    canUse: false,
    results: [] as any[],
  },

  async onShow() {
    const state = appStore.getState();
    const school = await schoolService.getById(state.selectedSchoolId);
    this.setData({
      schoolName: school.schoolName,
      canUse: ['member', 'founder', 'reviewer'].includes(state.actingRole),
    });
    if (['member', 'founder', 'reviewer'].includes(state.actingRole)) {
      await this.handleSearch();
    }
  },

  handleInput(event: any) {
    this.setData({ keyword: event.detail.value });
  },

  async handleSearch() {
    if (!this.data.canUse) {
      return;
    }
    const results = await crossClassService.search(this.data.keyword, appStore.getState().selectedSchoolId);
    this.setData({ results });
  },

  handleContact(event: any) {
    const userId = event.currentTarget.dataset.userId;
    wx.navigateTo({ url: `${ROUTES.contactApply}?userId=${userId}&type=cross_class` });
  },
});
