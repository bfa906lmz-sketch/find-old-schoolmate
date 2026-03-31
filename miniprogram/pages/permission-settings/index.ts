import { crossClassScopeOptions, reviewAvailabilityOptions } from '../../constants/options';
import { appStore } from '../../stores/app-store';
import { userService } from '../../services/index';
import { privacySummary } from '../../utils/privacy';

Page({
  data: {
    showAvatar: true,
    showContact: false,
    crossClassScopes: crossClassScopeOptions.map((item) => item.label),
    crossClassIndex: 0,
    reviewAvailabilityOptions: reviewAvailabilityOptions.map((item) => item.label),
    reviewAvailabilityIndex: 0,
    summary: '',
  },

  async onShow() {
    const me = await userService.getCurrentUser();
    const crossClassIndex = crossClassScopeOptions.findIndex((item) => item.value === me.privacy.crossClassScope);
    const reviewAvailabilityIndex = reviewAvailabilityOptions.findIndex((item) => item.value === me.privacy.reviewerAvailable);
    this.setData({
      showAvatar: me.privacy.showAvatar,
      showContact: me.privacy.showContact,
      crossClassIndex: crossClassIndex < 0 ? 0 : crossClassIndex,
      reviewAvailabilityIndex: reviewAvailabilityIndex < 0 ? 0 : reviewAvailabilityIndex,
      summary: privacySummary(me.privacy),
    });
  },

  handleAvatarChange(event: any) {
    appStore.updatePrivacySettings({ showAvatar: event.detail.value });
    this.onShow();
  },

  handleContactChange(event: any) {
    appStore.updatePrivacySettings({ showContact: event.detail.value });
    this.onShow();
  },

  handleScopeChange(event: any) {
    const index = Number(event.detail.value);
    appStore.updatePrivacySettings({ crossClassScope: crossClassScopeOptions[index].value });
    this.onShow();
  },

  handleReviewChange(event: any) {
    const index = Number(event.detail.value);
    appStore.updatePrivacySettings({ reviewerAvailable: reviewAvailabilityOptions[index].value });
    this.onShow();
  },
});
