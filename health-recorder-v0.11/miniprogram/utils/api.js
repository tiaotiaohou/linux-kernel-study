// 统一请求封装：携带 Bearer 令牌，不使用 Cookie（小程序环境更稳定）。
function request(method, path, data) {
  const app = getApp();
  return new Promise((resolve, reject) => {
    const header = { "content-type": "application/json" };
    if (app.globalData.token) {
      header.Authorization = "Bearer " + app.globalData.token;
    }
    wx.request({
      url: app.globalData.apiBase + path,
      method,
      data: data || {},
      header,
      success(res) {
        const body = res.data || {};
        if (body.ok === true) {
          resolve(body.data);
          return;
        }
        const error = new Error(body.error || "请求失败");
        error.status = res.statusCode;
        reject(error);
      },
      fail() {
        reject(new Error("网络连接失败，请检查服务端地址与网络"));
      }
    });
  });
}

module.exports = {
  request,
  get: (path) => request("GET", path),
  post: (path, data) => request("POST", path, data),
  put: (path, data) => request("PUT", path, data),
  del: (path) => request("DELETE", path)
};
