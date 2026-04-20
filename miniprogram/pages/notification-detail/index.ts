import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, notificationService } from '../../services/index';

const actionLabelMap = {
  open_founder_invite: '去查看联合创始人邀请',
  open_class_pending: '去查看班级待激活进度',
} as const;

Page({
  data: {
    item: undefined as any,
    actionLabel: '',
  },

  async onLoad(query: Record<string, string>) {
    const id = String(query.id || '').trim();
    if (!id) {
      wx.showToast({ title: '缺少通知信息', icon: 'none' });
      return;
    }

    try {
      const item = await notificationService.getById(id);
      if (!item) {
        wx.showToast({ title: '通知不存在', icon: 'none' });
        return;
      }
      if (!item.read) {
        await notificationService.markRead(id);
        item.read = true;
      }
      this.setData({
        item,
        actionLabel: item.action ? actionLabelMap[item.action] || '查看相关页面' : '',
      });
    } catch (error: any) {
      wx.showToast({ title: error?.message || '加载通知失败', icon: 'none' });
    }
  },

  async handleJump() {
    const item = this.data.item;
    if (!item?.classId || !item?.action) {
      return;
    }
    try {
      const classGroup = await classService.getById(String(item.classId));
      appStore.patch({
        selectedRegionId: classGroup?.regionId || appStore.getState().selectedRegionId,
        selectedSchoolId: classGroup?.schoolId || appStore.getState().selectedSchoolId,
        selectedClassId: String(item.classId),
      });

      if (item.action === 'open_founder_invite') {
        wx.navigateTo({ url: ROUTES.founderInvite });
        return;
      }
      if (item.action === 'open_class_pending') {
        wx.navigateTo({ url: ROUTES.classPending });
      }
    } catch (error: any) {
      wx.showToast({ title: error?.message || '跳转失败', icon: 'none' });
    }
  },
});
