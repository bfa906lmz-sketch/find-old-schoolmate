import { appStore } from '../../stores/app-store';
import { regionService } from '../../services/index';

Page({
  data: {
    provinces: [] as any[],
    cities: [] as any[],
    districts: [] as any[],
    provinceIndex: 0,
    cityIndex: 0,
    districtIndex: 0,
    preview: '',
  },

  async onLoad() {
    const provinces = await regionService.listByLevel('province');
    this.setData({ provinces });
    if (provinces.length) {
      await this.loadCities(provinces[0].id);
    }
  },

  async loadCities(provinceId: string) {
    const cities = await regionService.listByLevel('city', provinceId);
    this.setData({ cities, cityIndex: 0 });
    if (cities.length) {
      await this.loadDistricts(cities[0].id, cities[0].name);
    }
  },

  async loadDistricts(cityId: string, cityName?: string) {
    const districts = await regionService.listByLevel('district', cityId);
    const preview = [
      this.data.provinces[this.data.provinceIndex]?.name,
      cityName || this.data.cities[this.data.cityIndex]?.name,
      districts[0]?.name,
    ]
      .filter(Boolean)
      .join(' / ');
    this.setData({ districts, districtIndex: 0, preview });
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
    const preview = [
      this.data.provinces[this.data.provinceIndex]?.name,
      this.data.cities[this.data.cityIndex]?.name,
      this.data.districts[districtIndex]?.name,
    ]
      .filter(Boolean)
      .join(' / ');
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
