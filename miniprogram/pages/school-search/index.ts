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
    emptyTitle: '请先选择地域',
    emptyDescription: '先回到首页完成地域选择，再搜索学校。',
    resultSummary: '',
    results: [] as any[],
    loading: false,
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
        emptyTitle: '请先选择地域',
        emptyDescription: '先回到首页完成地域选择，再搜索学校。',
        resultSummary: '',
        results: [],
        loading: false,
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
          school,
          schoolTypeLabel: schoolTypeLabel(school.schoolType),
          verifyStatusLabel: verifyStatusLabel(school.verifyStatus),
          classes: (await classService.listBySchool(school.id)).filter((item) => item.regionId === regionId),
        })),
      );

      this.setData({
        regionLabel,
        emptyTitle: keyword ? '当前地域下未找到匹配学校' : '当前地域暂无已收录学校',
        emptyDescription: keyword
          ? `试试学校全称、简称或曾用名，结果仅限 ${regionLabel}。`
          : `还没有收录 ${regionLabel} 的学校词条，可先调整地域后再看。`,
        resultSummary: results.length
          ? keyword
            ? `在 ${regionLabel} 找到 ${results.length} 所与“${keyword}”相关的学校`
            : `当前地域已收录 ${results.length} 所学校，可继续输入关键词缩小范围`
          : '',
        results,
      });
    } catch (error) {
      console.error('load school search results failed', error);
      this.setData({
        resultSummary: '',
        results: [],
        emptyTitle: '学校搜索暂时不可用',
        emptyDescription: '请稍后重试，当前地域筛选条件会保留。',
      });
      wx.showToast({ title: '搜索失败，请稍后重试', icon: 'none' });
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

  handleSelectClass(event: any) {
    const { schoolId, classId } = event.currentTarget.dataset;
    appStore.setSchool(schoolId);
    appStore.setClass(classId);
    wx.navigateTo({ url: ROUTES.classClue });
  },

  handleCreateSchool() {
    wx.navigateTo({ url: buildCreateSchoolRoute(this.data.keyword) });
  },

  handleCreateClass(event: any) {
    const { schoolId } = event.currentTarget.dataset;
    appStore.setSchool(schoolId);
    wx.navigateTo({ url: ROUTES.classCreate });
  },
});
