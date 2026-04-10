import { schoolTypeOptions } from '../../constants/options';
import { ROUTES } from '../../constants/routes';
import { appStore } from '../../stores/app-store';
import { regionService, schoolService } from '../../services/index';
import { verifyStatusLabel } from '../../utils/format';

function normalizeSchoolName(value: string) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

function normalizeSchoolCompareName(value: string) {
  return normalizeSchoolName(value)
    .replace(/^深圳市/, '')
    .replace(/^北京市/, '')
    .replace(/^上海市/, '')
    .replace(/^广州市/, '')
    .replace(/^南山区/, '')
    .replace(/^朝阳区/, '')
    .replace(/^海淀区/, '')
    .replace(/^东城区/, '')
    .replace(/^西城区/, '');
}

Page({
  data: {
    regionLabel: '未选择地域',
    schoolName: '',
    remark: '',
    schoolTypeOptions: schoolTypeOptions.map((item) => item.label),
    schoolTypeIndex: 0,
    resultText: '',
    canSubmit: false,
    matchedSchools: [] as any[],
    duplicateSchoolId: '',
    checkingMatches: false,
  },

  async onLoad(options: Record<string, string>) {
    const prefillName = decodeURIComponent(options.prefillName || '').trim();
    if (prefillName) {
      this.setData({ schoolName: prefillName });
    }
  },

  async onShow() {
    const regionId = appStore.getState().selectedRegionId;
    if (!regionId) {
      this.setData({
        regionLabel: '未选择地域',
        canSubmit: false,
        matchedSchools: [],
        duplicateSchoolId: '',
      });
      return;
    }
    const trail = await regionService.getRegionTrail(regionId);
    this.setData({
      regionLabel: trail.length ? trail.map((item) => item.name).join(' / ') : '未选择地域',
      canSubmit: true,
    });
    await this.syncMatchedSchools(this.data.schoolName);
  },

  async syncMatchedSchools(rawName: string) {
    const regionId = appStore.getState().selectedRegionId;
    const schoolName = rawName.trim();
    if (!regionId || !schoolName) {
      this.setData({
        matchedSchools: [],
        duplicateSchoolId: '',
        checkingMatches: false,
      });
      return;
    }

    this.setData({ checkingMatches: true });
    try {
      const matchedSchools = await schoolService.search(schoolName, regionId);
      const normalizedName = normalizeSchoolName(schoolName);
      const normalizedCompareName = normalizeSchoolCompareName(schoolName);
      const duplicate = matchedSchools.find((item) => {
        const existingName = normalizeSchoolName(item.schoolName);
        const existingCompareName = normalizeSchoolCompareName(item.schoolName);
        return existingName === normalizedName || existingCompareName === normalizedCompareName;
      });
      this.setData({
        matchedSchools,
        duplicateSchoolId: duplicate?.id || '',
      });
    } catch (error) {
      this.setData({
        matchedSchools: [],
        duplicateSchoolId: '',
      });
    } finally {
      this.setData({ checkingMatches: false });
    }
  },

  async handleNameInput(event: any) {
    const schoolName = event.detail.value;
    this.setData({ schoolName });
    await this.syncMatchedSchools(schoolName);
  },

  handleRemarkInput(event: any) {
    this.setData({ remark: event.detail.value });
  },

  handleTypeChange(event: any) {
    this.setData({ schoolTypeIndex: Number(event.detail.value) });
  },

  async handleSubmit() {
    const regionId = appStore.getState().selectedRegionId;
    if (!regionId) {
      wx.showToast({ title: '请先选择地域', icon: 'none' });
      return;
    }
    if (!this.data.schoolName.trim()) {
      wx.showToast({ title: '请填写学校名称', icon: 'none' });
      return;
    }

    await this.syncMatchedSchools(this.data.schoolName);
    if (this.data.duplicateSchoolId) {
      const duplicate = this.data.matchedSchools.find((item: any) => item.id === this.data.duplicateSchoolId);
      if (duplicate) {
        appStore.setSchool(duplicate.id);
        this.setData({
          resultText: `已匹配到现有学校词条：${duplicate.schoolName} · ${verifyStatusLabel(duplicate.verifyStatus)}`,
        });
      }
      wx.showToast({ title: '该学校已存在，请直接使用现有词条', icon: 'none' });
      return;
    }

    const created = await schoolService.create({
      regionId,
      schoolName: this.data.schoolName.trim(),
      schoolType: schoolTypeOptions[this.data.schoolTypeIndex].value,
      remark: this.data.remark.trim(),
    });
    appStore.setSchool(created.id);
    this.setData({
      resultText: `学校词条已创建：${created.schoolName} · ${verifyStatusLabel(created.verifyStatus)}`,
    });
    wx.showToast({ title: '学校词条已创建', icon: 'success' });
    setTimeout(() => wx.redirectTo({ url: ROUTES.schoolSearch }), 350);
  },

  handleUseMatchedSchool(event: any) {
    const schoolId = String(event.currentTarget.dataset.schoolId || '');
    if (!schoolId) {
      return;
    }
    appStore.setSchool(schoolId);
    wx.showToast({ title: '已选中现有学校词条', icon: 'success' });
    setTimeout(() => wx.redirectTo({ url: ROUTES.schoolSearch }), 250);
  },

  handlePickRegion() {
    wx.navigateTo({ url: ROUTES.regionPicker });
  },
});
