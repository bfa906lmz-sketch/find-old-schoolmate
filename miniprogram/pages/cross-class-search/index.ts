import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { authService, classService, crossClassService, schoolService } from '../../services/index';
import { roleLabel } from '../../utils/format';

Page({
  data: {
    keyword: '',
    schoolName: '未选择学校',
    sourceClassName: '未选择班级',
    canUse: false,
    usageHint: '',
    results: [] as any[],
  },

  async onShow() {
    const state = appStore.getState();
    const identity = await authService.getCurrentIdentity();
    const [school, classGroup] = await Promise.all([
      schoolService.getById(state.selectedSchoolId),
      classService.getById(state.selectedClassId),
    ]);
    const canUse = identity.canUseCrossClass && identity.isClassMember;
    this.setData({
      schoolName: school?.schoolName || '未选择学校',
      sourceClassName: classGroup?.displayName || '未选择班级',
      canUse,
      usageHint: canUse
        ? `当前以 ${roleLabel(state.actingRole)} 身份，从 ${classGroup?.displayName || '当前班级'} 发起跨班查找。`
        : '请先拥有一个已认证班级身份，并完成基础档案初始化后再使用。',
    });
    if (canUse) {
      await this.handleSearch();
    } else {
      this.setData({ results: [] });
    }
  },

  handleInput(event: any) {
    this.setData({ keyword: event.detail.value });
  },

  async handleSearch() {
    if (!this.data.canUse) {
      return;
    }
    const results = await crossClassService.search(this.data.keyword, appStore.getState().selectedSchoolId);
    this.setData({ results });
  },

  handleContact(event: any) {
    const userId = event.currentTarget.dataset.userId;
    wx.navigateTo({ url: `${ROUTES.contactApply}?userId=${userId}&type=cross_class` });
  },
});
