import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { authService, crossClassService, schoolService } from '../../services/index';

Page({
  data: {
    leads: [] as any[],
    schoolName: '未选择学校',
    canUse: false,
    usageHint: '',
  },

  async onShow() {
    const state = appStore.getState();
    const identity = await authService.getCurrentIdentity();
    const school = await schoolService.getById(state.selectedSchoolId);
    const canUse = identity.canUseCrossClass && identity.isClassMember;
    const leads = canUse
      ? (await crossClassService.listReachable()).filter((item) => item.schoolId === state.selectedSchoolId)
      : [];
    this.setData({
      leads,
      schoolName: school?.schoolName || '未选择学校',
      canUse,
      usageHint: canUse ? '仅展示当前学校内已开放接收跨班申请的旧识线索。' : '请先拥有已认证班级身份再查看。',
    });
  },

  handleContact(event: any) {
    const userId = event.currentTarget.dataset.userId;
    wx.navigateTo({ url: `${ROUTES.contactApply}?userId=${userId}&type=cross_class` });
  },
});
