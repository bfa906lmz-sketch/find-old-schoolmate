import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { classService, regionService, schoolService } from '../../services/index';
import { schoolTypeLabel, verifyStatusLabel } from '../../utils/format';

Page({
  data: {
    schoolId: '',
    schoolName: '未选择学校',
    schoolTypeText: '',
    verifyStatusText: '',
    regionLabel: '未选择地域',
    remark: '',
    aliasText: '',
    formerNameText: '',
    classCountText: '0 个班级',
    classes: [] as any[],
    emptyDescription: '当前学校下还没有班级，可先创建班级进入冷启动。',
  },

  async onShow() {
    const state = appStore.getState();
    const { selectedSchoolId, selectedRegionId } = state;

    if (!selectedSchoolId || !selectedRegionId) {
      this.setData({
        schoolId: '',
        schoolName: '未选择学校',
        schoolTypeText: '',
        verifyStatusText: '',
        regionLabel: selectedRegionId ? '请选择学校' : '未选择地域',
        remark: '',
        aliasText: '',
        formerNameText: '',
        classCountText: '0 个班级',
        classes: [],
      });
      return;
    }

    const [school, trail, classList] = await Promise.all([
      schoolService.getById(selectedSchoolId),
      regionService.getRegionTrail(selectedRegionId),
      classService.listBySchool(selectedSchoolId),
    ]);
    const classes = classList.filter((item) => item.regionId === selectedRegionId);

    this.setData({
      schoolId: selectedSchoolId,
      schoolName: school.schoolName,
      schoolTypeText: schoolTypeLabel(school.schoolType),
      verifyStatusText: verifyStatusLabel(school.verifyStatus),
      regionLabel: trail.length ? trail.map((item) => item.name).join(' / ') : '当前地域',
      remark: school.remark || '暂无补充说明',
      aliasText: school.aliases.length ? school.aliases.join('、') : '暂无简称',
      formerNameText: school.formerNames.length ? school.formerNames.join('、') : '暂无曾用名',
      classCountText: `${classes.length} 个班级`,
      classes,
    });
  },

  handleOpenClass(event: any) {
    const classId = String(event.currentTarget.dataset.classId || '');
    if (!classId) {
      return;
    }
    appStore.setClass(classId);
    wx.navigateTo({ url: ROUTES.classClue });
  },

  handleCreateClass() {
    wx.navigateTo({ url: ROUTES.classCreate });
  },

  handleFeedback() {
    wx.navigateTo({ url: ROUTES.feedback });
  },
});
