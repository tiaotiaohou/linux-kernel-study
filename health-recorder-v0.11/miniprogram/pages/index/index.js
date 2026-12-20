const api = require("../../utils/api");

const app = getApp();

function todayKey() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
}

Page({
  data: {
    date: "",
    maxDate: "",
    user: null,
    nickname: "朋友",
    goal: 2000,
    totalMl: 0,
    percent: 0,
    water: [],
    exerciseCount: 0,
    exerciseMinutes: 0,
    exercise: [],
    amount: "250",
    minutes: "20",
    km: "3",
    typeIndex: 0,
    types: ["跑步", "散步", "骑行", "拉伸", "瑜伽"],
    typeKeys: ["run", "walk", "cycle", "stretch", "yoga"],
    error: "",
    loading: false
  },

  onShow() {
    if (!app.globalData.token) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }
    this.setData({ user: app.globalData.user, date: this.data.date || todayKey(), maxDate: todayKey() });
    this.loadDay();
  },

  onPullDownRefresh() {
    this.loadDay().finally(() => wx.stopPullDownRefresh());
  },

  onDateChange(event) {
    this.setData({ date: event.detail.value });
    this.loadDay();
  },

  loadDay() {
    const date = this.data.date;
    return api
      .get("/api/day?date=" + date)
      .then((data) => {
        const totalMl = data.water.reduce((sum, item) => sum + item.ml, 0);
        const goal = data.goal || 2000;
        this.setData({
          nickname: data.nickname,
          goal,
          totalMl,
          percent: Math.round((totalMl / goal) * 100),
          water: data.water,
          exerciseCount: data.exercise.length,
          exerciseMinutes: data.exercise.reduce((sum, item) => sum + item.minutes, 0),
          exercise: data.exercise,
          error: ""
        });
      })
      .catch((error) => this.setData({ error: error.message }));
  },

  onAmountInput(event) {
    this.setData({ amount: event.detail.value });
  },

  addWater() {
    const amount = Number(String(this.data.amount).trim());
    if (!Number.isInteger(amount) || amount < 1 || amount > 2000) {
      this.setData({ error: "水量必须是 1–2000 的整数" });
      return;
    }
    this.setData({ loading: true });
    api
      .post("/api/water", { date: this.data.date, id: "mp_" + Date.now().toString(36), ml: amount })
      .then(() => this.loadDay())
      .catch((error) => this.setData({ error: error.message }))
      .finally(() => this.setData({ loading: false }));
  },

  undoWater(event) {
    api
      .del("/api/water/" + event.currentTarget.dataset.id)
      .then(() => this.loadDay())
      .catch((error) => this.setData({ error: error.message }));
  },

  onTypeChange(event) {
    this.setData({ typeIndex: Number(event.detail.value) });
  },

  onMinutesInput(event) {
    this.setData({ minutes: event.detail.value });
  },

  onKmInput(event) {
    this.setData({ km: event.detail.value });
  },

  addExercise() {
    const typeIndex = this.data.typeIndex;
    const typeKey = this.data.typeKeys[typeIndex];
    const minutes = Number(String(this.data.minutes).trim());
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      this.setData({ error: "分钟必须是 1–1440 的整数" });
      return;
    }
    const needsDistance = ["run", "walk", "cycle"].indexOf(typeKey) >= 0;
    const km = Number(String(this.data.km).trim());
    if (needsDistance && (!(km > 0) || km > 1000)) {
      this.setData({ error: "请输入大于 0 的公里数" });
      return;
    }
    this.setData({ loading: true });
    api
      .post("/api/exercise", {
        date: this.data.date,
        id: "mp_e_" + Date.now().toString(36),
        type: typeKey,
        km: needsDistance ? km : null,
        minutes
      })
      .then(() => this.loadDay())
      .catch((error) => this.setData({ error: error.message }))
      .finally(() => this.setData({ loading: false }));
  },

  undoExercise(event) {
    api
      .del("/api/exercise/" + event.currentTarget.dataset.id)
      .then(() => this.loadDay())
      .catch((error) => this.setData({ error: error.message }));
  },

  logout() {
    api
      .post("/api/logout", {})
      .catch(() => {})
      .finally(() => {
        app.clearSession();
        wx.redirectTo({ url: "/pages/login/login" });
      });
  }
});
