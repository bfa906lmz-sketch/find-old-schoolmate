import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, schoolService, userService } from '../../services/index';
import { privacySummary } from '../../utils/privacy';
import { roleLabel } from '../../utils/format';

Page({
  data: {
    userName: '',
    intro: '',
    actingRole: '',
    schoolName: '',
    className: '',
    privacyText: '',
    links: [
      { title: '权限设置', route: ROUTES.permissionSettings },
      { title: '误建反馈', route: ROUTES.feedback },
      { title: '审核队列', route: ROUTES.reviewQueue },
    ],
  },

  async onShow() {
    const state = appStore.getState();
    const [user, school, classGroup] = await Promise.all([
      userService.getCurrentUser(),
      schoolService.getById(state.selectedSchoolId),
      classService.getById(state.selectedClassId),
    ]);
    this.setData({
      userName: user.realName,
      intro: user.intro,
      actingRole: roleLabel(state.actingRole),
      schoolName: school.schoolName,
      className: classGroup.displayName,
      privacyText: privacySummary(user.privacy),
    });
  },

  handleNavigate(event: any) {
    const route = event.currentTarget.dataset.route;
    wx.navigateTo({ url: route });
  },
});
