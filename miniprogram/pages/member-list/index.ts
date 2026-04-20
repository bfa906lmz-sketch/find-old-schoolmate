import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { authService, userService } from '../../services/index';
import { roleLabel } from '../../utils/format';
import { contactPreview, maskName } from '../../utils/privacy';

Page({
  data: {
    actingRole: '',
    members: [] as any[],
  },

  async onShow() {
    const state = appStore.getState();
    const identity = await authService.getCurrentIdentity();
    if (!identity.isClassMember) {
      wx.showToast({ title: identity.classIsActive ? '仅已认证成员可查看' : '班级尚未激活，当前不可查看成员列表', icon: 'none' });
      wx.redirectTo({ url: ROUTES.classClue });
      return;
    }
    const members = await userService.listClassMembers(state.selectedClassId);
    this.setData({
      actingRole: state.actingRole,
      members: members.map((item) => ({
        id: item.user.id,
        name: identity.isClassMember ? item.user.realName : maskName(item.user.realName),
        role: roleLabel(item.membership.role),
        intro: item.user.intro,
        avatarText: item.user.privacy.showAvatar ? '头像展示占位开启' : '头像已隐藏',
        contactText: contactPreview('13800138000', item.user.privacy.showContact),
        canContact: item.user.id !== state.currentUserId,
      })),
    });
  },

  handleContact(event: any) {
    const userId = event.currentTarget.dataset.userId;
    wx.navigateTo({ url: `${ROUTES.contactApply}?userId=${userId}&type=same_class` });
  },
});
