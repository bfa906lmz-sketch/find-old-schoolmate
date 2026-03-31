import { appStore } from '../../stores/app-store';
import { classService, contactService, userService } from '../../services/index';

Page({
  data: {
    targetUserId: 'u-zhangqiang',
    requestType: 'cross_class',
    targetName: '',
    className: '',
    relationDesc: '',
    submitted: false,
  },

  async onLoad(query: Record<string, string>) {
    const targetUserId = query.userId || 'u-zhangqiang';
    const requestType = query.type || 'cross_class';
    this.setData({ targetUserId, requestType });
  },

  async onShow() {
    const [targetUser, classGroup] = await Promise.all([
      userService.getById(this.data.targetUserId),
      classService.getById(appStore.getState().selectedClassId),
    ]);
    this.setData({
      targetName: targetUser?.realName || '目标用户',
      className: classGroup.displayName,
    });
  },

  handleInput(event: any) {
    this.setData({ relationDesc: event.detail.value });
  },

  async handleSubmit() {
    if (!this.data.relationDesc.trim()) {
      wx.showToast({ title: '请填写联系说明', icon: 'none' });
      return;
    }
    await contactService.submit({
      toUserId: this.data.targetUserId,
      sourceClassId: appStore.getState().selectedClassId,
      relationDesc: this.data.relationDesc.trim(),
      requestType: this.data.requestType as 'same_class' | 'cross_class',
    });
    this.setData({ submitted: true, relationDesc: '' });
    wx.showToast({ title: '联系申请已发送', icon: 'success' });
  },
});
