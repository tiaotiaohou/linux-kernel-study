// 健康记录小程序入口：复用网站服务端与账号体系。
App({
  globalData: {
    // 开发时用电脑局域网地址，并在开发者工具中勾选“不校验合法域名”。
    apiBase: "http://127.0.0.1:8000",
    token: "",
    user: null
  },

  onLaunch() {
    const token = wx.getStorageSync("hr_token");
    const user = wx.getStorageSync("hr_user");
    if (token) {
      this.globalData.token = token;
      this.globalData.user = user || null;
    }
  },

  setSession(token, user) {
    this.globalData.token = token;
    this.globalData.user = user;
    wx.setStorageSync("hr_token", token);
    wx.setStorageSync("hr_user", user);
  },

  clearSession() {
    this.globalData.token = "";
    this.globalData.user = null;
    wx.removeStorageSync("hr_token");
    wx.removeStorageSync("hr_user");
  }
});
