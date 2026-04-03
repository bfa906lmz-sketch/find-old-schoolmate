import { CLOUD_ENV_ID, ENABLE_CLOUD_TRACE_USER } from './config/env';
import { authService, userService } from './services';

async function bootstrapAuth() {
  const session = await authService.getSession();
  if (session.loginStatus === 'anonymous') {
    return;
  }
  await userService.getCurrentUser();
  if (session.phoneBound && !session.initialized) {
    await authService.initializeProfile();
  }
}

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
    bootstrapAuth().catch((error) => {
      console.warn('auth bootstrap skipped', error);
    });
  },
});
