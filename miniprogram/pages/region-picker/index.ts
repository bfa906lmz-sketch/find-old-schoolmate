import { appStore } from '../../stores/app-store';
import { regionService } from '../../services/index';
import { RegionNode } from '../../types/domain';

Page({
  data: {
    provinces: [] as RegionNode[],
    cities: [] as RegionNode[],
    districts: [] as RegionNode[],
    provinceIndex: 0,
    cityIndex: 0,
    districtIndex: 0,
    preview: '',
  },

  async onLoad() {
    await this.initializeSelection();
  },

  buildPreview(
    provinceName = this.data.provinces[this.data.provinceIndex]?.name,
    cityName = this.data.cities[this.data.cityIndex]?.name,
    districtName = this.data.districts[this.data.districtIndex]?.name,
  ) {
    return [provinceName, cityName, districtName].filter(Boolean).join(' / ');
  },

  findIndex(list: RegionNode[], targetId?: string) {
    if (!targetId) {
      return 0;
    }
    const index = list.findIndex((item) => item.id === targetId);
    return index >= 0 ? index : 0;
  },

  async initializeSelection() {
    const [provinces, trail] = await Promise.all([
      regionService.listByLevel('province'),
      regionService.getRegionTrail(appStore.getState().selectedRegionId),
    ]);

    if (!provinces.length) {
      this.setData({
        provinces: [],
        cities: [],
        districts: [],
        preview: '',
      });
      return;
    }

    const provinceIndex = this.findIndex(provinces, trail[0]?.id);
    const province = provinces[provinceIndex];
    this.setData({ provinces, provinceIndex, cityIndex: 0, districtIndex: 0 });
    await this.loadCities(province.id, trail[1]?.id, trail[2]?.id);
  },

  async loadCities(provinceId: string, selectedCityId?: string, selectedDistrictId?: string) {
    const cities = await regionService.listByLevel('city', provinceId);
    if (!cities.length) {
      this.setData({
        cities: [],
        districts: [],
        cityIndex: 0,
        districtIndex: 0,
        preview: this.buildPreview(this.data.provinces[this.data.provinceIndex]?.name),
      });
      return;
    }

    const cityIndex = this.findIndex(cities, selectedCityId);
    const city = cities[cityIndex];
    this.setData({ cities, cityIndex, districtIndex: 0 });
    await this.loadDistricts(city.id, city.name, selectedDistrictId);
  },

  async loadDistricts(cityId: string, cityName?: string, selectedDistrictId?: string) {
    const districts = await regionService.listByLevel('district', cityId);
    const districtIndex = this.findIndex(districts, selectedDistrictId);
    const preview = this.buildPreview(
      this.data.provinces[this.data.provinceIndex]?.name,
      cityName || this.data.cities[this.data.cityIndex]?.name,
      districts[districtIndex]?.name,
    );
    this.setData({ districts, districtIndex, preview });
  },

  async handleProvinceChange(event: any) {
    const provinceIndex = Number(event.detail.value);
    this.setData({ provinceIndex, cityIndex: 0, districtIndex: 0 });
    const provinceId = this.data.provinces[provinceIndex].id;
    await this.loadCities(provinceId);
  },

  async handleCityChange(event: any) {
    const cityIndex = Number(event.detail.value);
    this.setData({ cityIndex, districtIndex: 0 });
    const city = this.data.cities[cityIndex];
    await this.loadDistricts(city.id, city.name);
  },

  handleDistrictChange(event: any) {
    const districtIndex = Number(event.detail.value);
    const preview = this.buildPreview(
      this.data.provinces[this.data.provinceIndex]?.name,
      this.data.cities[this.data.cityIndex]?.name,
      this.data.districts[districtIndex]?.name,
    );
    this.setData({ districtIndex, preview });
  },

  handleSave() {
    const district = this.data.districts[this.data.districtIndex];
    if (!district) {
      wx.showToast({ title: '请选择区县', icon: 'none' });
      return;
    }
    appStore.setRegion(district.id);
    wx.showToast({ title: '已切换地域', icon: 'success' });
    setTimeout(() => wx.navigateBack(), 300);
  },
});
