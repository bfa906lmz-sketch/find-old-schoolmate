import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, notificationService } from '../../services/index';

const categoryLabelMap = {
  activation: '激活',
  review: '审核',
  contact: '联系',
  system: '系统',
  class_group: '班级',
} as const;

Page({
  data: {
    items: [] as any[],
    unreadCount: 0,
  },

  async onShow() {
    const items = await notificationService.list();
    const normalizedItems = items.map((item) => ({
      ...item,
      categoryLabel: categoryLabelMap[item.category] || item.category,
    }));
    this.setData({
      items: normalizedItems,
      unreadCount: normalizedItems.filter((item) => !item.read).length,
    });
  },

  async handleOpenNotification(event: any) {
    const { id, read, classId, action } = event.currentTarget.dataset;
    if (!id) {
      return;
    }

    try {
      if (!read) {
        await notificationService.markRead(String(id));
      }
      const items = this.data.items.map((item: any) => (item.id === id ? { ...item, read: true } : item));
      this.setData({
        items,
        unreadCount: items.filter((item: any) => !item.read).length,
      });
      if (classId && (action === 'open_founder_invite' || action === 'open_class_pending')) {
        const classGroup = await classService.getById(String(classId));
        appStore.patch({
          selectedRegionId: classGroup?.regionId || appStore.getState().selectedRegionId,
          selectedSchoolId: classGroup?.schoolId || appStore.getState().selectedSchoolId,
          selectedClassId: String(classId),
        });
      }
      if (classId && action === 'open_founder_invite') {
        wx.navigateTo({ url: ROUTES.founderInvite });
        return;
      }
      if (classId && action === 'open_class_pending') {
        wx.navigateTo({ url: ROUTES.classPending });
      }
    } catch (error: any) {
      wx.showToast({ title: error?.message || '通知状态更新失败', icon: 'none' });
    }
  },
});
