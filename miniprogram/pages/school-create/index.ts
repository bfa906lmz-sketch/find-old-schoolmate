import { schoolTypeOptions } from '../../constants/options';
import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { regionService, schoolService } from '../../services/index';
import { verifyStatusLabel } from '../../utils/format';

Page({
  data: {
    regionLabel: '',
    schoolName: '',
    remark: '',
    schoolTypeOptions: schoolTypeOptions.map((item) => item.label),
    schoolTypeIndex: 0,
    resultText: '',
  },

  async onShow() {
    const trail = await regionService.getRegionTrail(appStore.getState().selectedRegionId);
    this.setData({
      regionLabel: trail.map((item) => item.name).join(' / '),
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
    if (!this.data.schoolName.trim()) {
      wx.showToast({ title: '请填写学校名称', icon: 'none' });
      return;
    }
    const created = await schoolService.create({
      regionId: appStore.getState().selectedRegionId,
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
});
