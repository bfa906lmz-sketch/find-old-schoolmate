import { anchorTypeOptions } from '../../constants/options';
import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, regionService, schoolService } from '../../services/index';

Page({
  data: {
    schoolName: '',
    regionLabel: '',
    anchorTypeOptions: anchorTypeOptions.map((item) => item.label),
    anchorTypeIndex: 0,
    anchorYear: '1999',
    classNumber: '1',
    memoryHintsText: '班主任姓黄\n教室靠东侧',
    duplicates: [] as any[],
  },

  async onShow() {
    const state = appStore.getState();
    const [school, trail] = await Promise.all([
      schoolService.getById(state.selectedSchoolId),
      regionService.getRegionTrail(state.selectedRegionId),
    ]);
    this.setData({
      schoolName: school?.schoolName || '未选择学校',
      regionLabel: trail.map((item) => item.name).join(' / '),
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
    const anchorYear = Number(this.data.anchorYear);
    const classNumber = Number(this.data.classNumber);
    if (!anchorYear || !classNumber) {
      wx.showToast({ title: '请填写年份和班级号', icon: 'none' });
      return;
    }
    const result = await classService.create({
      schoolId: appStore.getState().selectedSchoolId,
      regionId: appStore.getState().selectedRegionId,
      anchorType: anchorTypeOptions[this.data.anchorTypeIndex].value,
      anchorYear,
      classNumber,
      memoryHintsText: this.data.memoryHintsText,
    });
    if (result.duplicates.length) {
      this.setData({ duplicates: result.duplicates });
      wx.showToast({ title: '发现相似班级', icon: 'none' });
      return;
    }
    wx.showToast({ title: '班级已创建', icon: 'success' });
    wx.redirectTo({ url: ROUTES.classPending });
  },

  handleUseDuplicate(event: any) {
    const classId = event.currentTarget.dataset.classId;
    appStore.setClass(classId);
    wx.navigateTo({ url: ROUTES.classClue });
  },
});
