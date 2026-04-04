import { anchorTypeOptions } from '../../constants/options';
import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, regionService, schoolService } from '../../services/index';

Page({
  data: {
    schoolName: '未选择学校',
    regionLabel: '未选择地域',
    anchorTypeOptions: anchorTypeOptions.map((item) => item.label),
    anchorTypeIndex: 0,
    anchorYear: '1999',
    classNumber: '1',
    memoryHintsText: '班主任姓黄\n教室靠东侧',
    duplicates: [] as any[],
    canSubmit: false,
  },

  async onShow() {
    const state = appStore.getState();
    const { selectedSchoolId, selectedRegionId } = state;

    if (!selectedSchoolId || !selectedRegionId) {
      this.setData({
        schoolName: '未选择学校',
        regionLabel: selectedRegionId ? '请选择学校' : '未选择地域',
        canSubmit: false,
      });
      return;
    }

    const [school, trail] = await Promise.all([
      schoolService.getById(selectedSchoolId),
      regionService.getRegionTrail(selectedRegionId),
    ]);
    this.setData({
      schoolName: school?.schoolName || '未选择学校',
      regionLabel: trail.length ? trail.map((item) => item.name).join(' / ') : '未选择地域',
      canSubmit: Boolean(school),
    });
  },

  handleAnchorTypeChange(event: any) {
    this.setData({ anchorTypeIndex: Number(event.detail.value) });
  },

  handleYearInput(event: any) {
    this.setData({ anchorYear: event.detail.value });
  },

  handleClassNumberInput(event: any) {
    this.setData({ classNumber: event.detail.value });
  },

  handleHintsInput(event: any) {
    this.setData({ memoryHintsText: event.detail.value });
  },

  async handleSubmit() {
    const { selectedSchoolId, selectedRegionId } = appStore.getState();
    if (!selectedSchoolId || !selectedRegionId) {
      wx.showToast({ title: '请先确认地域和学校', icon: 'none' });
      return;
    }

    const anchorYear = Number(this.data.anchorYear);
    const classNumber = Number(this.data.classNumber);
    const memoryHints = this.data.memoryHintsText
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);

    if (!anchorYear || !classNumber) {
      wx.showToast({ title: '请填写年份和班级号', icon: 'none' });
      return;
    }
    if (anchorYear < 1900 || anchorYear > 2099) {
      wx.showToast({ title: '年份需在 1900-2099 之间', icon: 'none' });
      return;
    }
    if (classNumber < 1 || classNumber > 99) {
      wx.showToast({ title: '班级号需在 1-99 之间', icon: 'none' });
      return;
    }
    if (!memoryHints.length) {
      wx.showToast({ title: '请至少填写 1 条公开记忆线索', icon: 'none' });
      return;
    }

    try {
      const result = await classService.create({
        schoolId: selectedSchoolId,
        regionId: selectedRegionId,
        anchorType: anchorTypeOptions[this.data.anchorTypeIndex].value,
        anchorYear,
        classNumber,
        memoryHintsText: memoryHints.join('\n'),
      });
      const duplicates = Array.isArray(result?.duplicates) ? result.duplicates : [];
      if (duplicates.length) {
        this.setData({ duplicates });
        wx.showToast({ title: '发现相似班级，建议优先复用', icon: 'none' });
        return;
      }
      wx.showToast({ title: '班级已创建，进入待激活', icon: 'success' });
      wx.redirectTo({ url: ROUTES.classPending });
    } catch (error) {
      const message = error instanceof Error ? error.message : '创建班级失败';
      this.setData({ duplicates: [] });
      wx.showToast({ title: message, icon: 'none' });
    }
  },

  handleUseDuplicate(event: any) {
    const { classId, status } = event.currentTarget.dataset;
    appStore.setClass(classId);
    if (status === 'pending_activation') {
      wx.navigateTo({ url: ROUTES.classPending });
      return;
    }
    wx.navigateTo({ url: ROUTES.classClue });
  },

  handlePickRegion() {
    wx.navigateTo({ url: ROUTES.regionPicker });
  },

  handlePickSchool() {
    wx.navigateTo({ url: ROUTES.schoolSearch });
  },
});
