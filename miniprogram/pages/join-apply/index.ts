import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, joinRequestService } from '../../services/index';

Page({
  data: {
    className: '',
    relationDesc: '',
    materialsText: '',
    submitted: false,
  },

  async onShow() {
    const classGroup = await classService.getById(appStore.getState().selectedClassId);
    this.setData({
      className: classGroup.displayName,
    });
  },

  handleRelationInput(event: any) {
    this.setData({ relationDesc: event.detail.value });
  },

  handleMaterialsInput(event: any) {
    this.setData({ materialsText: event.detail.value });
  },

  async handleSubmit() {
    if (!this.data.relationDesc.trim()) {
      wx.showToast({ title: '请填写关系说明', icon: 'none' });
      return;
    }
    await joinRequestService.submit({
      classId: appStore.getState().selectedClassId,
      relationDesc: this.data.relationDesc.trim(),
      materialsText: this.data.materialsText.trim(),
    });
    this.setData({ submitted: true });
    wx.showToast({ title: '申请已提交', icon: 'success' });
  },

  handleOpenQueue() {
    wx.navigateTo({ url: ROUTES.reviewQueue });
  },
});
