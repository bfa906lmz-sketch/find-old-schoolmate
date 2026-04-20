import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, regionService, schoolService } from '../../services/index';
import { schoolTypeLabel, verifyStatusLabel } from '../../utils/format';

function buildCreateSchoolRoute(keyword: string) {
  const trimmed = keyword.trim();
  if (!trimmed) {
    return ROUTES.schoolCreate;
  }
  return `${ROUTES.schoolCreate}?prefillName=${encodeURIComponent(trimmed)}`;
}

Page({
  data: {
    keyword: '',
    regionLabel: '未选择地域',
    resultSummary: '',
    results: [] as any[],
    loading: false,
    emptyTitle: '请先选择地域',
    emptyDescription: '先选择地域，再开始找学校。',
  },

  async onShow() {
    await this.loadResults();
  },

  async loadResults() {
    const state = appStore.getState();
    const keyword = this.data.keyword.trim();
    const regionId = state.selectedRegionId;

    if (!regionId) {
      this.setData({
        regionLabel: '未选择地域',
        resultSummary: '',
        results: [],
        loading: false,
        emptyTitle: '请先选择地域',
        emptyDescription: '先选择地域，再开始找学校。',
      });
      return;
    }

    this.setData({ loading: true });

    try {
      const [trail, schoolList] = await Promise.all([
        regionService.getRegionTrail(regionId),
        schoolService.search(keyword, regionId),
      ]);
      const regionLabel = trail.length ? trail.map((item) => item.name).join(' / ') : '当前地域';
      const results = await Promise.all(
        schoolList.map(async (school) => ({
          id: school.id,
          schoolName: school.schoolName,
          schoolTypeText: schoolTypeLabel(school.schoolType),
          verifyStatusText: verifyStatusLabel(school.verifyStatus),
          classCount: (await classService.listBySchool(school.id)).filter((item) => item.regionId === regionId).length,
        })),
      );

      this.setData({
        regionLabel,
        resultSummary: results.length
          ? keyword
            ? `在 ${regionLabel} 找到 ${results.length} 所与“${keyword}”相关的学校`
            : `当前地域已收录 ${results.length} 所学校`
          : '',
        results,
        emptyTitle: keyword ? '当前地域下未找到匹配学校' : '当前地域暂无已收录学校',
        emptyDescription: keyword
          ? `可试试学校全称、简称或曾用名，结果仅限 ${regionLabel}。`
          : `当前还没有收录 ${regionLabel} 的学校词条，可直接补建。`,
      });
    } catch (error) {
      console.error('home load results failed', error);
      this.setData({
        resultSummary: '',
        results: [],
        emptyTitle: '学校搜索暂时不可用',
        emptyDescription: '请稍后重试，当前地域筛选会保留。',
      });
      wx.showToast({ title: '加载失败，请稍后重试', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  handleKeywordInput(event: any) {
    this.setData({ keyword: event.detail.value });
  },

  async handleSearch() {
    await this.loadResults();
  },

  handlePickRegion() {
    wx.navigateTo({ url: ROUTES.regionPicker });
  },

  handleOpenNotifications() {
    wx.switchTab({ url: ROUTES.notifications });
  },

  handleOpenProfile() {
    wx.switchTab({ url: ROUTES.profile });
  },

  handleOpenSchool(event: any) {
    const schoolId = String(event.currentTarget.dataset.schoolId || '');
    if (!schoolId) {
      return;
    }
    appStore.setSchool(schoolId);
    appStore.setClass('');
    wx.navigateTo({ url: ROUTES.schoolTerm });
  },

  handleCreateSchool() {
    wx.navigateTo({ url: buildCreateSchoolRoute(this.data.keyword) });
  },
});
