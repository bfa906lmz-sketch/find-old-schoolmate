import { CLOUD_ENV_ID, ENABLE_CLOUD_TRACE_USER } from './config/env';
import { authService, userService } from './services/index';

async function bootstrapAuth() {
  try {
    const session = await authService.getSession();
    if (session.loginStatus === 'anonymous') {
      return;
    }
    await userService.getCurrentUser();
  } catch (error) {
    console.warn('bootstrapAuth error:', error);
  }
}

App({
  onLaunch() {
    if (typeof wx !== 'undefined' && wx.cloud) {
      wx.cloud.init({
        traceUser: ENABLE_CLOUD_TRACE_USER,
        env: CLOUD_ENV_ID || undefined,
      });
      console.log('Cloud initialized with env:', CLOUD_ENV_ID);
    }
    bootstrapAuth().catch((error) => {
      console.warn('auth bootstrap skipped', error);
    });
  },
  globalData: {
    userInfo: null
  }
});
