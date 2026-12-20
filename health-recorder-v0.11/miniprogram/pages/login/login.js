const api = require("../../utils/api");

const app = getApp();

Page({
  data: {
    username: "",
    password: "",
    error: "",
    loading: false
  },

  onUsernameInput(event) {
    this.setData({ username: event.detail.value });
  },

  onPasswordInput(event) {
    this.setData({ password: event.detail.value });
  },

  submit(event) {
    const mode = event.currentTarget.dataset.mode;
    const username = this.data.username.trim();
    const password = this.data.password;
    if (username.length < 2) {
      this.setData({ error: "用户名至少 2 个字符" });
      return;
    }
    if (password.length < 6) {
      this.setData({ error: "密码至少 6 位" });
      return;
    }
    this.setData({ loading: true, error: "" });
    api
      .post(mode === "register" ? "/api/register" : "/api/login", { username, password })
      .then((data) => {
        if (!data.token) {
          throw new Error("服务端未返回登录令牌");
        }
        app.setSession(data.token, data.user);
        wx.reLaunch({ url: "/pages/index/index" });
      })
      .catch((error) => this.setData({ error: error.message }))
      .finally(() => this.setData({ loading: false }));
  }
});
