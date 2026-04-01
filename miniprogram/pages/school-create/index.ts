import { schoolTypeOptions } from '../../constants/options';
import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { regionService, schoolService } from '../../services/index';
import { verifyStatusLabel } from '../../utils/format';

Page({
  data: {
    regionLabel: '未选择地域',
    schoolName: '',
    remark: '',
    schoolTypeOptions: schoolTypeOptions.map((item) => item.label),
    schoolTypeIndex: 0,
    resultText: '',
    canSubmit: false,
  },

  onLoad(options: Record<string, string>) {
    const prefillName = decodeURIComponent(options.prefillName || '').trim();
    if (prefillName) {
      this.setData({ schoolName: prefillName });
    }
  },

  async onShow() {
    const regionId = appStore.getState().selectedRegionId;
    if (!regionId) {
      this.setData({
        regionLabel: '未选择地域',
        canSubmit: false,
      });
      return;
    }
    const trail = await regionService.getRegionTrail(regionId);
    this.setData({
      regionLabel: trail.length ? trail.map((item) => item.name).join(' / ') : '未选择地域',
      canSubmit: true,
    });
  },

  handleNameInput(event: any) {
    this.setData({ schoolName: event.detail.value });
  },

  handleRemarkInput(event: any) {
    this.setData({ remark: event.detail.value });
  },

  handleTypeChange(event: any) {
    this.setData({ schoolTypeIndex: Number(event.detail.value) });
  },

  async handleSubmit() {
    const regionId = appStore.getState().selectedRegionId;
    if (!regionId) {
      wx.showToast({ title: '请先选择地域', icon: 'none' });
      return;
    }
    if (!this.data.schoolName.trim()) {
      wx.showToast({ title: '请填写学校名称', icon: 'none' });
      return;
    }
    const created = await schoolService.create({
      regionId,
      schoolName: this.data.schoolName.trim(),
      schoolType: schoolTypeOptions[this.data.schoolTypeIndex].value,
      remark: this.data.remark.trim(),
    });
    appStore.setSchool(created.id);
    this.setData({
      resultText: `学校词条已创建：${created.schoolName} · ${verifyStatusLabel(created.verifyStatus)}`,
    });
    wx.showToast({ title: '学校词条已创建', icon: 'success' });
    setTimeout(() => wx.redirectTo({ url: ROUTES.schoolSearch }), 350);
  },

  handlePickRegion() {
    wx.navigateTo({ url: ROUTES.regionPicker });
  },
});
