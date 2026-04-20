import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { authService, classService, governanceService, joinRequestService, messageBoardService, schoolService, userService } from '../../services/index';

const memberEntries = [
  { title: '成员列表', route: ROUTES.memberList },
  { title: '留言板', route: ROUTES.messageBoard },
  { title: '联系申请', route: ROUTES.contactApply },
  { title: '审核队列', route: ROUTES.reviewQueue, permission: 'canReview' },
  { title: '跨班找旧识', route: ROUTES.crossClassSearch },
  { title: '可联系旧识', route: ROUTES.reachableAlumni },
];

Page({
  data: {
    className: '',
    schoolName: '',
    stats: [] as Array<{ label: string; value: string | number }>,
    governanceTips: [
      '成员实名可见，但头像 / 联系方式是否展示由本人控制',
      '留言板仅做协作，不做点赞和热门排序',
      '班级需长期维持至少两位有效审核人',
    ],
    auditLogs: [] as any[],
    latestAnnouncement: undefined as any,
    latestPosts: [] as any[],
    memberEntries: [] as Array<{ title: string; route: string }>,
  },

  async onShow() {
    const state = appStore.getState();
    const identity = await authService.getCurrentIdentity();
    if (!identity.isClassMember) {
      wx.showToast({ title: identity.classIsActive ? '请先完成成员认证' : '班级尚未激活，请先留在公开线索页', icon: 'none' });
      wx.redirectTo({ url: ROUTES.classClue });
      return;
    }

    const [classGroup, school, members, audits, queue, posts] = await Promise.all([
      classService.getById(state.selectedClassId),
      schoolService.getById(state.selectedSchoolId),
      userService.listClassMembers(state.selectedClassId),
      governanceService.listAuditLogs(state.selectedClassId),
      joinRequestService.listByClass(state.selectedClassId),
      messageBoardService.list(state.selectedClassId),
    ]);
    const visibleEntries = memberEntries.filter((item) => {
      if (item.permission === 'canReview') {
        return identity.canReview;
      }
      return true;
    });
    const latestAnnouncement = posts.find((item) => item.type === 'announcement');
    this.setData({
      className: classGroup.displayName,
      schoolName: school.schoolName,
      stats: [
        { label: '已认证成员', value: members.length },
        { label: '创始人', value: classGroup.founderIds.length },
        { label: '待审核申请', value: queue.items.filter((item) => item.status === 'pending').length },
        { label: '审核 SLA', value: `${classGroup.reviewSlaDays} 天` },
      ],
      auditLogs: audits.slice(0, 3),
      latestAnnouncement,
      latestPosts: posts.filter((item) => item.type === 'post').slice(0, 2),
      memberEntries: visibleEntries,
    });
  },

  handleNavigate(event: any) {
    const route = event.currentTarget.dataset.route;
    wx.navigateTo({ url: route });
  },
});
