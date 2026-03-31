import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { userService } from '../../services/index';
import { contactPreview, maskName } from '../../utils/privacy';

Page({
  data: {
    actingRole: '',
    members: [] as any[],
  },

  async onShow() {
    const state = appStore.getState();
    const members = await userService.listClassMembers(state.selectedClassId);
    this.setData({
      actingRole: state.actingRole,
      members: members.map((item) => ({
        id: item.user.id,
        name: ['member', 'founder', 'reviewer'].includes(state.actingRole) ? item.user.realName : maskName(item.user.realName),
        role: item.membership.role,
        intro: item.user.intro,
        contactText: contactPreview('13800138000', item.user.privacy.showContact),
      })),
    });
  },

  handleContact(event: any) {
    const userId = event.currentTarget.dataset.userId;
    wx.navigateTo({ url: `${ROUTES.contactApply}?userId=${userId}&type=same_class` });
  },
});
