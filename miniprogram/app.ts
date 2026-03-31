App({
  onLaunch() {
    if (typeof wx !== 'undefined' && wx.cloud) {
      try {
        wx.cloud.init({
          traceUser: true,
        });
      } catch (error) {
        console.warn('cloud init skipped', error);
      }
    }
  },
});
