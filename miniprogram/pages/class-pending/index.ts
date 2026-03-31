import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, founderInviteService } from '../../services/index';

Page({
  data: {
    className: '',
    founderCount: 0,
    inviteCount: 0,
    status: 'pending_activation',
    rules: [
      '第一个创建者创建后，班级进入待激活状态',
      '必须再有 1 位可信创始人确认，班级才正式激活',
      '激活后才开放正式入班审核流',
    ],
  },

  async onShow() {
    const classId = appStore.getState().selectedClassId;
    const [classGroup, invites] = await Promise.all([
      classService.getById(classId),
      founderInviteService.listByClass(classId),
    ]);
    this.setData({
      className: classGroup.displayName,
      founderCount: classGroup.founderIds.length,
      inviteCount: invites.length,
      status: classGroup.status,
    });
  },

  handleInviteFounder() {
    wx.navigateTo({ url: ROUTES.founderInvite });
  },

  handleViewInner() {
    wx.navigateTo({ url: ROUTES.classHome });
  },
});
