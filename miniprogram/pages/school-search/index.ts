import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, regionService, schoolService } from '../../services/index';
import { schoolTypeLabel, verifyStatusLabel } from '../../utils/format';

Page({
  data: {
    keyword: '',
    regionLabel: '',
    results: [] as any[],
    loading: false,
  },

  async onShow() {
    await this.loadResults();
  },

  async loadResults() {
    const state = appStore.getState();
    this.setData({ loading: true });
    const [trail, schoolList] = await Promise.all([
      regionService.getRegionTrail(state.selectedRegionId),
      schoolService.search(this.data.keyword, state.selectedRegionId),
    ]);
    const results = await Promise.all(
      schoolList.map(async (school) => ({
        id: school.id,
        school,
        schoolTypeLabel: schoolTypeLabel(school.schoolType),
        verifyStatusLabel: verifyStatusLabel(school.verifyStatus),
        classes: await classService.listBySchool(school.id),
      })),
    );
    this.setData({
      regionLabel: trail.map((item) => item.name).join(' / '),
      results,
      loading: false,
    });
  },

  handleKeywordInput(event: any) {
    this.setData({ keyword: event.detail.value });
  },

  handleSearch() {
    this.loadResults();
  },

  handleCreateSchool() {
    wx.navigateTo({ url: ROUTES.schoolCreate });
  },

  handleSelectClass(event: any) {
    const { schoolId, classId } = event.currentTarget.dataset;
    appStore.setSchool(schoolId);
    appStore.setClass(classId);
    wx.navigateTo({ url: ROUTES.classClue });
  },

  handleCreateClass(event: any) {
    const { schoolId } = event.currentTarget.dataset;
    appStore.setSchool(schoolId);
    wx.navigateTo({ url: ROUTES.classCreate });
  },
});
