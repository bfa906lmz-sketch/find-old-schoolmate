import { CLOUD_ENV_ID, ENABLE_CLOUD_TRACE_USER } from './config/env';
import { authService } from './services';

App({
  onLaunch() {
    if (typeof wx !== 'undefined' && wx.cloud) {
      try {
        wx.cloud.init({
          traceUser: ENABLE_CLOUD_TRACE_USER,
          env: CLOUD_ENV_ID || undefined,
        });
      } catch (error) {
        console.warn('cloud init skipped', error);
      }
    }
    authService.initializeProfile().catch((error) => {
      console.warn('profile init skipped', error);
    });
  },
});
