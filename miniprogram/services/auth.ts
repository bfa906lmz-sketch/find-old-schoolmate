import { PrivacySettings } from '../types/domain';
import { runServiceCall } from './shared';

export const authService = {
  getSession() {
    return runServiceCall((adapter) => adapter.auth.getSession());
  },
  initializeProfile(payload?: { realName?: string; nickname?: string; avatar?: string; intro?: string }) {
    return runServiceCall((adapter) => adapter.auth.initializeProfile(payload));
  },
  loginWithWechat() {
    return runServiceCall((adapter) => adapter.auth.loginWithWechat());
  },
  bindPhoneNumber(phoneNumber?: string) {
    return runServiceCall((adapter) => adapter.auth.bindPhoneNumber(phoneNumber));
  },
  getCurrentIdentity() {
    return runServiceCall((adapter) => adapter.auth.getCurrentIdentity());
  },
  updatePrivacySettings(partial: Partial<PrivacySettings>) {
    return runServiceCall((adapter) => adapter.auth.updatePrivacySettings(partial));
  },
};
