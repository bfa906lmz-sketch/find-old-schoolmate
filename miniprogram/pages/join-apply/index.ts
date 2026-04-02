import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, joinRequestService, userService } from '../../services/index';

Page({
  data: {
    className: '',
    userName: '',
    relationDesc: '',
    materialsText: '',
    materialsImages: [] as string[],
    requestStatus: '',
    submitted: false,
  },

  async onShow() {
    const state = appStore.getState();
    const [classGroup, user, queue] = await Promise.all([
      classService.getById(state.selectedClassId),
      userService.getCurrentUser(),
      joinRequestService.listByClass(state.selectedClassId),
    ]);
    const existingRequest = queue.items.find((item) => item.applicantId === state.currentUserId);
    this.setData({
      className: classGroup.displayName,
      userName: user.realName,
      relationDesc: existingRequest?.relationDesc || '',
      materialsText: existingRequest?.materialsText || '',
      requestStatus: existingRequest ? `当前已有申请：${existingRequest.status}` : '',
      submitted: !!existingRequest && ['pending', 'approved'].includes(existingRequest.status),
      materialsImages: existingRequest?.materialsImages || [],
    });
  },

  handleRelationInput(event: any) {
    this.setData({ relationDesc: event.detail.value });
  },

  handleMaterialsInput(event: any) {
    this.setData({ materialsText: event.detail.value });
  },

  handleChooseImage() {
    const currentCount = this.data.materialsImages.length;
    if (currentCount >= 3) {
      wx.showToast({ title: '最多上传 3 张', icon: 'none' });
      return;
    }
    wx.chooseImage({
      count: 3 - currentCount,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (result) => {
        this.setData({
          materialsImages: [...this.data.materialsImages, ...result.tempFilePaths].slice(0, 3),
        });
      },
    });
  },

  handleRemoveImage(event: any) {
    const index = Number(event.currentTarget.dataset.index);
    const nextImages = [...this.data.materialsImages];
    nextImages.splice(index, 1);
    this.setData({ materialsImages: nextImages });
  },

  async handleSubmit() {
    if (!this.data.relationDesc.trim()) {
      wx.showToast({ title: '请填写关系说明', icon: 'none' });
      return;
    }
    try {
      await joinRequestService.submit({
        classId: appStore.getState().selectedClassId,
        relationDesc: this.data.relationDesc.trim(),
        materialsText: this.data.materialsText.trim(),
        materialsImages: this.data.materialsImages,
      });
      this.setData({ submitted: true, requestStatus: '当前已有申请：pending' });
      wx.showToast({ title: '申请已提交', icon: 'success' });
    } catch (error: any) {
      wx.showToast({ title: error?.message || '提交失败', icon: 'none' });
    }
  },

  handleOpenQueue() {
    wx.navigateTo({ url: ROUTES.reviewQueue });
  },
});
