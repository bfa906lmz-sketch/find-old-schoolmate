import { appStore } from '../../stores/app-store';
import { governanceService, schoolService, classService } from '../../services/index';

const feedbackOptions = [
  { label: '学校重复 / 误建', value: 'school_duplicate', targetType: 'school' },
  { label: '班级重复 / 误建', value: 'class_duplicate', targetType: 'class' },
  { label: '学校名不准确', value: 'wrong_school_name', targetType: 'school' },
  { label: '班级信息错误', value: 'wrong_class_info', targetType: 'class' },
  { label: '其他误建问题', value: 'misbuilt_entry', targetType: 'class' },
] as const;

Page({
  data: {
    feedbackOptions: feedbackOptions.map((item) => item.label),
    feedbackIndex: 0,
    content: '',
    submitted: false,
    targetTypeText: '',
    targetName: '',
    targetId: '',
  },

  async onShow() {
    await this.syncTarget(this.data.feedbackIndex);
  },

  getFallbackTargetName(option: (typeof feedbackOptions)[number], state: ReturnType<typeof appStore.getState>) {
    if (option.targetType === 'school') {
      return state.selectedSchoolName || '未选择学校';
    }
    return state.selectedClassName || state.selectedSchoolName || '未选择班级';
  },

  async syncTarget(feedbackIndex: number) {
    const state = appStore.getState();
    const option = feedbackOptions[feedbackIndex];
    const [school, classGroup] = await Promise.all([
      state.selectedSchoolId ? schoolService.getById(state.selectedSchoolId) : Promise.resolve(null),
      state.selectedClassId ? classService.getById(state.selectedClassId) : Promise.resolve(null),
    ]);
    const targetId = option.targetType === 'school' ? state.selectedSchoolId : state.selectedClassId || state.selectedSchoolId;
    const fallbackTargetName = this.getFallbackTargetName(option, state);
    const targetName = option.targetType === 'school'
      ? school?.schoolName || fallbackTargetName
      : classGroup?.displayName || school?.schoolName || fallbackTargetName;
    this.setData({
      feedbackIndex,
      targetTypeText: option.targetType === 'school' ? '学校词条' : '班级词条',
      targetName,
      targetId,
    });
  },

  handleContentInput(event: any) {
    this.setData({ content: event.detail.value });
  },

  async handleTypeChange(event: any) {
    await this.syncTarget(Number(event.detail.value));
  },

  async handleSubmit() {
    if (!this.data.targetId) {
      wx.showToast({ title: '当前缺少反馈对象', icon: 'none' });
      return;
    }
    if (!this.data.content.trim()) {
      wx.showToast({ title: '请填写反馈说明', icon: 'none' });
      return;
    }
    try {
      await governanceService.submitFeedback({
        targetId: this.data.targetId,
        feedbackType: feedbackOptions[this.data.feedbackIndex].value as any,
        content: this.data.content.trim(),
      });
      this.setData({ submitted: true, content: '' });
      wx.showToast({ title: '反馈已提交', icon: 'success' });
    } catch (error: any) {
      wx.showToast({ title: error?.message || '提交失败', icon: 'none' });
    }
  },
});
