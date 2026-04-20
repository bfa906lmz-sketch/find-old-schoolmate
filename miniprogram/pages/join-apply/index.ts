import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { authService, classService, joinRequestService, userService } from '../../services/index';

const blockingStatuses = ['pending', 'approved', 'cooldown'];

Page({
  data: {
    className: '',
    userName: '',
    relationDesc: '',
    materialsText: '',
    materialsImages: [] as string[],
    imageNames: [] as string[],
    requestStatus: '',
    submitted: false,
    canSubmit: false,
    submitHint: '',
  },

  async onShow() {
    const state = appStore.getState();
    const [classGroup, user, queue, identity] = await Promise.all([
      classService.getById(state.selectedClassId),
      userService.getCurrentUser(),
      joinRequestService.listByClass(state.selectedClassId),
      authService.getCurrentIdentity(),
    ]);
    const existingRequest = queue.items.find((item) => item.applicantId === state.currentUserId);
    const isClassMember = identity.isClassMember;
    const classPending = classGroup.status !== 'active';
    const hasBlockingRequest = !!existingRequest && blockingStatuses.includes(existingRequest.status);
    const canSubmit = !isClassMember && !classPending && !hasBlockingRequest;

    this.setData({
      className: classGroup.displayName,
      userName: user.realName,
      relationDesc: existingRequest?.relationDesc || '',
      materialsText: existingRequest?.materialsText || '',
      requestStatus: existingRequest ? `当前已有申请：${existingRequest.status}` : '',
      submitted: hasBlockingRequest,
      canSubmit,
      submitHint: isClassMember
        ? '你已经是该班级成员，无需重复申请。'
        : classPending
          ? '该班级尚未激活，正式入班申请暂未开放。'
          : hasBlockingRequest
            ? '你已有处理中 / 已通过 / 冷却中的申请，暂不能重复提交。'
            : '需填写关系说明，可补充文字与图片材料。',
      materialsImages: existingRequest?.materialsImages || [],
      imageNames: (existingRequest?.materialsImages || []).map((item) => this.getImageName(item)),
    });
  },

  handleRelationInput(event: any) {
    this.setData({ relationDesc: event.detail.value });
  },

  handleMaterialsInput(event: any) {
    this.setData({ materialsText: event.detail.value });
  },

  getImageName(path: string) {
    if (!path) {
      return '';
    }
    const normalized = String(path).split('?')[0];
    const parts = normalized.split('/');
    return parts[parts.length - 1] || normalized;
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
        const nextImages = [...this.data.materialsImages, ...result.tempFilePaths].slice(0, 3);
        this.setData({
          materialsImages: nextImages,
          imageNames: nextImages.map((item) => this.getImageName(item)),
        });
      },
    });
  },

  handleRemoveImage(event: any) {
    const index = Number(event.currentTarget.dataset.index);
    const nextImages = [...this.data.materialsImages];
    nextImages.splice(index, 1);
    this.setData({
      materialsImages: nextImages,
      imageNames: nextImages.map((item) => this.getImageName(item)),
    });
  },

  async handleSubmit() {
    if (!this.data.canSubmit) {
      wx.showToast({ title: this.data.submitHint || '当前不可提交', icon: 'none' });
      return;
    }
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
      this.setData({ submitted: true, canSubmit: false, requestStatus: '当前已有申请：pending', submitHint: '申请已进入待审核队列，请等待两位有效审核人处理。' });
      wx.showToast({ title: '申请已提交', icon: 'success' });
    } catch (error: any) {
      wx.showToast({ title: error?.message || '提交失败', icon: 'none' });
    }
  },

  handleOpenQueue() {
    wx.navigateTo({ url: ROUTES.reviewQueue });
  },
});
