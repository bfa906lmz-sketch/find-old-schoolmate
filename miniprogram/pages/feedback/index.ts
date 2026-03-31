import { appStore } from '../../stores/app-store';
import { governanceService } from '../../services/index';

const feedbackOptions = [
  { label: '学校重复 / 误建', value: 'school_duplicate' },
  { label: '班级重复 / 误建', value: 'class_duplicate' },
  { label: '学校名不准确', value: 'wrong_school_name' },
  { label: '班级信息错误', value: 'wrong_class_info' },
  { label: '其他误建问题', value: 'misbuilt_entry' },
];

Page({
  data: {
    feedbackOptions: feedbackOptions.map((item) => item.label),
    feedbackIndex: 0,
    content: '',
    submitted: false,
  },

  handleContentInput(event: any) {
    this.setData({ content: event.detail.value });
  },

  handleTypeChange(event: any) {
    this.setData({ feedbackIndex: Number(event.detail.value) });
  },

  async handleSubmit() {
    if (!this.data.content.trim()) {
      wx.showToast({ title: '请填写反馈说明', icon: 'none' });
      return;
    }
    await governanceService.submitFeedback({
      targetId: appStore.getState().selectedClassId,
      feedbackType: feedbackOptions[this.data.feedbackIndex].value as any,
      content: this.data.content.trim(),
    });
    this.setData({ submitted: true, content: '' });
    wx.showToast({ title: '反馈已提交', icon: 'success' });
  },
});
