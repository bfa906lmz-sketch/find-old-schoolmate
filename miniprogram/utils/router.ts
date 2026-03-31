export function go(url: string) {
  wx.navigateTo({ url });
}

export function switchTab(url: string) {
  wx.switchTab({ url });
}

export function back() {
  wx.navigateBack();
}
