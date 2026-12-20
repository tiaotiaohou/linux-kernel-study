/* 健康记录 v0.2B（Python + SQLite 同步版）前端。
 * 约定：保存成功以服务端返回为准；网络失败时显示错误，不把“读不到”显示成 0。
 */
(function () {
  "use strict";

  var WATER_STEP = 250;
  var DEFAULT_GOAL = 2000;
  var DEFAULT_NICKNAME = "朋友";
  var SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
  var EXERCISE_TYPES = {
    run: { label: "跑步", distance: true },
    walk: { label: "散步", distance: true },
    cycle: { label: "骑行", distance: true },
    stretch: { label: "拉伸", distance: false },
    yoga: { label: "瑜伽", distance: false }
  };

  var els = {
    greeting: document.getElementById("greeting"),
    todayLabel: document.getElementById("todayLabel"),
    netStatus: document.getElementById("netStatus"),
    dateInput: document.getElementById("dateInput"),
    dateToday: document.getElementById("dateToday"),
    dateYesterday: document.getElementById("dateYesterday"),
    nicknameForm: document.getElementById("nicknameForm"),
    nicknameInput: document.getElementById("nicknameInput"),
    nicknameHint: document.getElementById("nicknameHint"),
    addWater: document.getElementById("addWater"),
    waterForm: document.getElementById("waterForm"),
    waterMl: document.getElementById("waterMl"),
    waterError: document.getElementById("waterError"),
    goalInput: document.getElementById("goalInput"),
    saveGoal: document.getElementById("saveGoal"),
    goalHint: document.getElementById("goalHint"),
    waterTitle: document.getElementById("waterTitle"),
    waterHint: document.getElementById("waterHint"),
    waterTotal: document.getElementById("waterTotal"),
    waterPercent: document.getElementById("waterPercent"),
    waterRemain: document.getElementById("waterRemain"),
    waterProgress: document.getElementById("waterProgress"),
    waterBar: document.getElementById("waterBar"),
    waterList: document.getElementById("waterList"),
    waterEmpty: document.getElementById("waterEmpty"),
    exerciseTitle: document.getElementById("exerciseTitle"),
    exerciseForm: document.getElementById("exerciseForm"),
    exerciseType: document.getElementById("exerciseType"),
    kmField: document.getElementById("kmField"),
    exerciseKm: document.getElementById("exerciseKm"),
    exerciseMinutes: document.getElementById("exerciseMinutes"),
    exerciseError: document.getElementById("exerciseError"),
    exerciseCount: document.getElementById("exerciseCount"),
    exerciseDuration: document.getElementById("exerciseDuration"),
    exerciseList: document.getElementById("exerciseList"),
    exerciseEmpty: document.getElementById("exerciseEmpty"),
    imageInput: document.getElementById("imageInput"),
    imagePreview: document.getElementById("imagePreview"),
    recognizeBtn: document.getElementById("recognizeBtn"),
    aiError: document.getElementById("aiError"),
    aiDraft: document.getElementById("aiDraft"),
    aiWarnings: document.getElementById("aiWarnings"),
    draftType: document.getElementById("draftType"),
    draftDate: document.getElementById("draftDate"),
    draftKm: document.getElementById("draftKm"),
    draftKmField: document.getElementById("draftKmField"),
    draftMinutes: document.getElementById("draftMinutes"),
    draftError: document.getElementById("draftError"),
    confirmDraft: document.getElementById("confirmDraft"),
    cancelDraft: document.getElementById("cancelDraft"),
    statsRange: document.getElementById("statsRange"),
    statGoalDays: document.getElementById("statGoalDays"),
    statExerciseDays: document.getElementById("statExerciseDays"),
    statWaterTotal: document.getElementById("statWaterTotal"),
    statExerciseMinutes: document.getElementById("statExerciseMinutes"),
    waterChart: document.getElementById("waterChart"),
    exerciseChart: document.getElementById("exerciseChart"),
    statsTable: document.getElementById("statsTable"),
    planRange: document.getElementById("planRange"),
    planList: document.getElementById("planList"),
    planDate: document.getElementById("planDate"),
    planType: document.getElementById("planType"),
    planMinutes: document.getElementById("planMinutes"),
    planAdd: document.getElementById("planAdd"),
    planPreview: document.getElementById("planPreview"),
    planPreviewList: document.getElementById("planPreviewList"),
    planSave: document.getElementById("planSave"),
    planCancel: document.getElementById("planCancel"),
    planText: document.getElementById("planText"),
    planAiBtn: document.getElementById("planAiBtn"),
    planAiError: document.getElementById("planAiError"),
    planAiQuestions: document.getElementById("planAiQuestions"),
    planThisWeek: document.getElementById("planThisWeek"),
    planNextWeek: document.getElementById("planNextWeek"),
    attemptInfo: document.getElementById("attemptInfo"),
    attemptIdText: document.getElementById("attemptIdText"),
    copyAttempt: document.getElementById("copyAttempt"),
    diagnosticsCard: document.getElementById("diagnosticsCard"),
    diagInput: document.getElementById("diagInput"),
    diagBtn: document.getElementById("diagBtn"),
    diagError: document.getElementById("diagError"),
    diagResult: document.getElementById("diagResult"),
    toast: document.getElementById("toast"),
    authCard: document.getElementById("authCard"),
    authForm: document.getElementById("authForm"),
    authUsername: document.getElementById("authUsername"),
    authPassword: document.getElementById("authPassword"),
    authError: document.getElementById("authError"),
    authHint: document.getElementById("authHint"),
    loginBtn: document.getElementById("loginBtn"),
    registerBtn: document.getElementById("registerBtn"),
    appContent: document.getElementById("appContent"),
    accountBar: document.getElementById("accountBar"),
    accountLabel: document.getElementById("accountLabel"),
    logoutBtn: document.getElementById("logoutBtn")
  };

  var state = {
    date: "",
    online: false,
    day: null,
    loading: false,
    user: null,
    editingId: null,
    editValue: null,
    lastAttempt: ""
  };
  var toastTimer = null;

  // ---------------------------------------------------------------- 工具
  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function shanghaiParts(timestamp) {
    var shifted = new Date(timestamp + SHANGHAI_OFFSET_MS);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hours: shifted.getUTCHours(),
      minutes: shifted.getUTCMinutes()
    };
  }

  function dateKey(timestamp) {
    var p = shanghaiParts(timestamp);
    return p.year + "-" + pad(p.month) + "-" + pad(p.day);
  }

  function todayKey() {
    return dateKey(Date.now());
  }

  function parseDateKey(key) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || "");
    if (!m) return null;
    return Date.parse(m[1] + "-" + m[2] + "-" + m[3] + "T00:00:00+08:00");
  }

  function shiftDateKey(key, days) {
    var base = parseDateKey(key);
    return base === null ? todayKey() : dateKey(base + days * 24 * 60 * 60 * 1000);
  }

  function formatClock(timestamp) {
    var p = shanghaiParts(timestamp);
    return pad(p.hours) + ":" + pad(p.minutes);
  }

  function weekdayIndex(dateKeyValue) {
    // 把日历日期当作 UTC 零点来取星期，避免东八区零点被算成前一天。
    return new Date(Date.parse(dateKeyValue + "T00:00:00Z")).getUTCDay();
  }

  function formatDateLabel(key) {
    var base = parseDateKey(key);
    if (base === null) return key;
    var p = shanghaiParts(base);
    var week = "日一二三四五六".charAt(weekdayIndex(key));
    var prefix = p.year === shanghaiParts(Date.now()).year ? "" : p.year + "年";
    return prefix + p.month + "月" + p.day + "日 星期" + week;
  }

  function formatKm(value) {
    return String(Number(Number(value).toFixed(1)));
  }

  function createId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      try {
        return "rec_" + crypto.randomUUID().replace(/-/g, "");
      } catch (error) {
        // 回退到时间戳编号。
      }
    }
    return "rec_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove("show");
    }, 2600);
  }

  function setNetStatus(text, isError) {
    els.netStatus.textContent = text;
    els.netStatus.classList.toggle("error-text", Boolean(isError));
  }

  function setActionsEnabled(enabled) {
    els.addWater.disabled = !enabled;
    els.waterForm.querySelector("button[type=submit]").disabled = !enabled;
    els.saveGoal.disabled = !enabled;
    els.exerciseForm.querySelector("button[type=submit]").disabled = !enabled;
    els.nicknameForm.querySelector("button[type=submit]").disabled = !enabled;
  }

  function showWaterError(message) {
    els.waterError.textContent = message;
    els.waterError.hidden = false;
  }

  function clearWaterError() {
    els.waterError.textContent = "";
    els.waterError.hidden = true;
  }

  function parseIntegerInput(raw, min, max) {
    var text = String(raw == null ? "" : raw).trim();
    if (!/^\d+$/.test(text)) {
      return null;
    }
    var value = Number(text);
    if (!Number.isInteger(value) || value < min || value > max) {
      return null;
    }
    return value;
  }

  // ---------------------------------------------------------------- API
  function request(method, path, body) {
    var controller = new AbortController();
    var timer = setTimeout(function () {
      controller.abort();
    }, 8000);
    return fetch(path, {
      method: method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      credentials: "same-origin"
    })
      .then(function (response) {
        return response
          .json()
          .catch(function () {
            return { ok: false, error: "服务端返回了无法解析的内容" };
          })
          .then(function (payload) {
            return { status: response.status, payload: payload };
          });
      })
      .then(function (result) {
        var payload = result.payload;
        if (!payload || payload.ok !== true) {
          var message = (payload && payload.error) || "请求失败";
          var error = new Error(message);
          error.apiError = true;
          error.status = result.status;
          error.unauthorized = result.status === 401;
          error.payload = payload;
          throw error;
        }
        return payload.data;
      })
      .catch(function (error) {
        if (!error.apiError) {
          var offline = new Error("连接服务端失败");
          offline.offline = true;
          throw offline;
        }
        throw error;
      })
      .finally(function () {
        clearTimeout(timer);
      });
  }

  // ---------------------------------------------------------------- 渲染
  function showAuthError(message) {
    els.authError.textContent = message || "";
    els.authError.hidden = !message;
  }

  function saveLastUser(user) {
    try {
      localStorage.setItem("health-recorder:lastUser", JSON.stringify(user));
    } catch (error) {
      // 存储不可用时忽略。
    }
  }

  function readLastUser() {
    try {
      var raw = localStorage.getItem("health-recorder:lastUser");
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function clearLastUser() {
    try {
      localStorage.removeItem("health-recorder:lastUser");
    } catch (error) {
      // 忽略。
    }
  }

  function showAuth(message) {
    state.user = null;
    state.day = null;
    state.online = false;
    els.authCard.hidden = false;
    els.appContent.hidden = true;
    els.accountBar.hidden = true;
    els.greeting.textContent = "你好，朋友";
    els.nicknameInput.value = "";
    showAuthError(message || "");
    clearLastUser();
    resetAi();
    els.waterList.replaceChildren();
    els.exerciseList.replaceChildren();
    els.statsTable.replaceChildren();
    els.waterTotal.textContent = "0 ml";
    els.waterPercent.textContent = "0%";
    els.waterRemain.textContent = "—";
    els.exerciseCount.textContent = "0 次";
    els.exerciseDuration.textContent = "0 分钟";
    els.statsRange.textContent = "";
    els.waterChart.replaceChildren();
    els.exerciseChart.replaceChildren();
    planState.pending = {};
    planState.items = [];
    els.planList.replaceChildren();
    els.planPreview.hidden = true;
    els.planAiQuestions.textContent = "";
    setAiError("");
    state.editingId = null;
    state.editValue = null;
    els.attemptInfo.hidden = true;
    els.attemptIdText.textContent = "";
    els.diagnosticsCard.hidden = true;
    els.diagResult.replaceChildren();
    els.diagError.hidden = true;
    els.diagInput.value = "";
  }

  function showApp(user) {
    state.user = user;
    els.authCard.hidden = true;
    els.appContent.hidden = false;
    els.accountBar.hidden = false;
    els.accountLabel.textContent = "账号 " + user.username;
    applyNickname(user.nickname || "朋友");
    els.diagnosticsCard.hidden = !user.is_admin;
    els.diagResult.replaceChildren();
    els.diagError.hidden = true;
    showAuthError("");
    saveLastUser(user);
  }

  function connectionFailureText() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return "当前离线，暂时看不到记录。联网后再刷新。";
    }
    return "连接服务端失败：请先在项目目录运行 python server/app.py。";
  }

  function renderOffline(message) {
    state.online = false;
    state.day = null;
    setNetStatus(message || connectionFailureText(), true);
    setActionsEnabled(false);
    els.waterTotal.textContent = "—";
    els.waterPercent.textContent = "—";
    els.waterRemain.textContent = "—";
    els.waterBar.style.width = "0%";
    els.exerciseCount.textContent = "—";
    els.exerciseDuration.textContent = "—";
    els.waterList.replaceChildren();
    els.exerciseList.replaceChildren();
    els.waterList.hidden = true;
    els.exerciseList.hidden = true;
    els.waterEmpty.hidden = false;
    els.exerciseEmpty.hidden = false;
    els.waterEmpty.textContent = "暂时读不到记录，请检查服务端";
    els.exerciseEmpty.textContent = "暂时读不到记录，请检查服务端";
  }

  function renderDay() {
    var day = state.day;
    if (!day) return;
    state.online = true;
    setActionsEnabled(true);
    setNetStatus("已连接服务端 · 数据保存在服务器", false);

    var isToday = state.date === todayKey();
    var goal = Number(day.goal) || DEFAULT_GOAL;
    els.dateInput.value = state.date;
    els.dateInput.max = todayKey();
    els.todayLabel.textContent = (isToday ? "今天 · " : "补记 · ") + formatDateLabel(state.date);
    els.waterTitle.textContent = (isToday ? "今日" : formatDateLabel(state.date) + " ") + "饮水";
    els.exerciseTitle.textContent = (isToday ? "今日" : formatDateLabel(state.date) + " ") + "运动";
    els.waterHint.textContent = (isToday ? "今日" : "当日") + "目标 " + goal + " ml";
    els.goalInput.value = goal;
    els.goalHint.textContent = "目标按日期单独保存，只影响当前选中的这一天。";

    var total = day.water.reduce(function (sum, record) {
      return sum + (Number(record.ml) || 0);
    }, 0);
    var percent = Math.round((total / goal) * 100);
    var remaining = Math.max(goal - total, 0);
    els.waterTotal.textContent = total + " ml";
    els.waterPercent.textContent = percent + "%";
    els.waterRemain.textContent = remaining > 0 ? remaining + " ml" : "已达成";
    els.waterRemain.classList.toggle("done", remaining === 0);
    els.waterBar.style.width = Math.min(percent, 100) + "%";
    els.waterProgress.setAttribute("aria-valuenow", String(Math.min(total, goal)));
    els.waterProgress.setAttribute("aria-valuemax", String(goal));
    els.waterProgress.setAttribute(
      "aria-valuetext",
      "已记录 " + total + " 毫升，目标 " + goal + " 毫升，完成 " + percent + "%"
    );

    els.waterList.replaceChildren();
    day.water.forEach(function (record) {
      var time = formatClock(record.ts);
      var ml = Number(record.ml) || 0;
      els.waterList.appendChild(
        createRecordItem(
          ml + " ml",
          time,
          "undo-water",
          record.id,
          "撤销 " + time + " 的 " + ml + " 毫升饮水记录"
        )
      );
    });
    els.waterList.hidden = day.water.length === 0;
    els.waterEmpty.hidden = day.water.length > 0;
    els.waterEmpty.textContent = isToday ? "今天还没有饮水记录" : "这一天还没有饮水记录";

    renderExercise();

    if (day.nickname && els.nicknameInput.value !== day.nickname) {
      applyNickname(day.nickname);
    } else if (day.nickname) {
      applyNickname(day.nickname, true);
    }
  }

  function renderExercise() {
    var day = state.day;
    if (!day) return;
    var isToday = state.date === todayKey();
    var totalMinutes = day.exercise.reduce(function (sum, record) {
      return sum + record.minutes;
    }, 0);
    els.exerciseCount.textContent = day.exercise.length + " 次";
    els.exerciseDuration.textContent = totalMinutes + " 分钟";
    els.exerciseList.replaceChildren();
    day.exercise.forEach(function (record) {
      var type = EXERCISE_TYPES[record.type];
      var time = formatClock(record.ts);
      var titleText = type ? type.label : record.type;
      if (record.km !== null && record.km !== undefined) {
        titleText += " · " + formatKm(record.km) + " 公里";
      }

      var li = document.createElement("li");
      var main = document.createElement("div");
      main.className = "record-main";
      var title = document.createElement("span");
      title.className = "record-title";
      title.textContent = titleText;
      var meta = document.createElement("span");
      meta.className = "record-meta";
      meta.textContent = record.minutes + " 分钟 · " + time;
      main.appendChild(title);
      main.appendChild(meta);
      li.appendChild(main);

      if (state.editingId === record.id) {
        var editWrap = document.createElement("div");
        editWrap.className = "record-edit";
        var input = document.createElement("input");
        input.type = "number";
        input.min = "1";
        input.max = "1440";
        input.step = "1";
        input.id = "editMinutes-" + record.id;
        input.value =
          state.editValue !== null ? String(state.editValue) : String(record.minutes);
        input.setAttribute("aria-label", "修改时长（分钟）");
        var save = document.createElement("button");
        save.type = "button";
        save.className = "btn subtle";
        save.textContent = "保存";
        save.dataset.action = "save-edit";
        save.dataset.id = record.id;
        var cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "btn subtle";
        cancel.textContent = "取消";
        cancel.dataset.action = "cancel-edit";
        editWrap.appendChild(input);
        editWrap.appendChild(save);
        editWrap.appendChild(cancel);
        li.appendChild(editWrap);
      } else {
        var actions = document.createElement("div");
        actions.className = "record-actions";
        var edit = document.createElement("button");
        edit.type = "button";
        edit.className = "btn subtle";
        edit.textContent = "修改";
        edit.dataset.action = "edit-exercise";
        edit.dataset.id = record.id;
        edit.setAttribute("aria-label", "修改 " + time + " 的" + titleText + "时长");
        var undo = document.createElement("button");
        undo.type = "button";
        undo.className = "btn subtle";
        undo.textContent = "撤销";
        undo.dataset.action = "undo-exercise";
        undo.dataset.id = record.id;
        undo.setAttribute("aria-label", "撤销 " + time + " 的" + titleText + "记录");
        actions.appendChild(edit);
        actions.appendChild(undo);
        li.appendChild(actions);
      }
      els.exerciseList.appendChild(li);
    });
    els.exerciseList.hidden = day.exercise.length === 0;
    els.exerciseEmpty.hidden = day.exercise.length > 0;
    els.exerciseEmpty.textContent = isToday ? "今天还没有运动记录" : "这一天还没有运动记录";
  }

  function createRecordItem(titleText, metaText, action, id, undoLabel) {
    var item = document.createElement("li");
    var main = document.createElement("div");
    main.className = "record-main";
    var title = document.createElement("span");
    title.className = "record-title";
    title.textContent = titleText;
    var meta = document.createElement("span");
    meta.className = "record-meta";
    meta.textContent = metaText;
    main.appendChild(title);
    main.appendChild(meta);

    var button = document.createElement("button");
    button.type = "button";
    button.className = "btn subtle";
    button.dataset.action = action;
    button.dataset.id = id;
    button.textContent = "撤销";
    button.setAttribute("aria-label", undoLabel);

    item.appendChild(main);
    item.appendChild(button);
    return item;
  }

  function applyNickname(nickname, keepInput) {
    els.greeting.textContent = "你好，" + nickname;
    if (!keepInput) els.nicknameInput.value = nickname;
  }

  function renderDate() {
    els.dateInput.value = state.date;
    els.dateInput.max = todayKey();
    els.todayLabel.textContent =
      (state.date === todayKey() ? "今天 · " : "补记 · ") + formatDateLabel(state.date);
  }

  // ---------------------------------------------------------------- 数据加载
  function loadDay(date) {
    state.date = date;
    state.loading = true;
    clearWaterError();
    renderDate();
    writeDateToUrl(date);
    return request("GET", "/api/day?date=" + encodeURIComponent(date))
      .then(function (data) {
        state.loading = false;
        state.day = data;
        renderDay();
        loadStats();
        loadPlan(planState.offset);
      })
      .catch(function (error) {
        state.loading = false;
        if (error.unauthorized) {
          showAuth("请先登录。");
          return;
        }
        if (error.offline) {
          renderOffline(connectionFailureText());
        } else {
          renderOffline(error.message);
        }
        renderStatsError();
      });
  }

  function reloadDay() {
    return loadDay(state.date);
  }

  function readDateFromUrl() {
    try {
      var value = new URLSearchParams(window.location.search).get("date");
      if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    } catch (error) {
      // 忽略
    }
    return null;
  }

  function writeDateToUrl(key) {
    try {
      var url = new URL(window.location.href);
      url.searchParams.set("date", key);
      window.history.replaceState(null, "", url.toString());
    } catch (error) {
      // 忽略
    }
  }

  function goToDate(key) {
    var normalized = key;
    if (!parseDateKey(normalized) || normalized > todayKey()) {
      normalized = todayKey();
      showToast("不能记录未来日期");
    }
    return loadDay(normalized);
  }

  // ---------------------------------------------------------------- 交互
  function showExerciseError(message) {
    els.exerciseError.textContent = message;
    els.exerciseError.hidden = false;
  }

  function clearExerciseError() {
    els.exerciseError.textContent = "";
    els.exerciseError.hidden = true;
  }

  function syncDistanceField() {
    var type = EXERCISE_TYPES[els.exerciseType.value];
    var needsDistance = Boolean(type && type.distance);
    els.kmField.hidden = !needsDistance;
    els.exerciseKm.required = needsDistance;
    if (!needsDistance) els.exerciseKm.value = "";
  }

  function handleApiError(error, fallback) {
    if (error.unauthorized) {
      showAuth("登录已过期，请重新登录。");
      return;
    }
    if (error.offline) {
      showToast("网络中断，保存结果未知，请刷新后确认");
      setNetStatus("网络中断：保存结果未确认。", true);
      return;
    }
    showToast(error.message || fallback);
  }

  function addWaterRecord(ml) {
    if (state.loading || !state.day) return Promise.resolve(false);
    var submit = els.waterForm.querySelector("button[type=submit]");
    els.addWater.disabled = true;
    submit.disabled = true;
    return request("POST", "/api/water", { date: state.date, id: createId(), ml: ml })
      .then(function (data) {
        state.day.water.unshift(data.record);
        renderDay();
        loadStats();
        showToast(data.created ? "已记录 " + ml + " ml 饮水" : "这条记录已存在");
        return true;
      })
      .catch(function (error) {
        handleApiError(error, "保存失败");
        return false;
      })
      .finally(function () {
        els.addWater.disabled = false;
        submit.disabled = false;
      });
  }

  // ---------------------------------------------------------------- 最近 7 天统计
  function svgEl(name, attrs, text) {
    var node = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.keys(attrs || {}).forEach(function (key) {
      node.setAttribute(key, attrs[key]);
    });
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function shortDate(dateStr) {
    return dateStr.slice(5);
  }

  function weekdayOf(dateStr) {
    return "周" + "日一二三四五六".charAt(weekdayIndex(dateStr));
  }

  function buildBarChart(container, days, pickValue, options) {
    var width = 420;
    var height = 170;
    var baseline = 140;
    var maxValue = 1;
    days.forEach(function (day) {
      maxValue = Math.max(maxValue, pickValue(day) || 0, options.reference ? options.reference(day) || 0 : 0);
    });
    var svg = svgEl("svg", {
      viewBox: "0 0 " + width + " " + height,
      preserveAspectRatio: "xMidYMid meet",
      role: "img",
      "aria-label": options.label
    });
    svg.appendChild(
      svgEl("line", { x1: 0, y1: baseline, x2: width, y2: baseline, stroke: "#cbd5e1", "stroke-width": 1 })
    );
    var slot = (width - 16) / Math.max(days.length, 1);
    days.forEach(function (day, index) {
      var value = pickValue(day) || 0;
      var barWidth = Math.min(38, slot - 12);
      var x = 8 + index * slot + (slot - barWidth) / 2;
      var barHeight = (value / maxValue) * 110;
      var y = baseline - barHeight;
      if (value > 0) {
        svg.appendChild(
          svgEl("rect", {
            x: x,
            y: y,
            width: barWidth,
            height: Math.max(barHeight, 2),
            rx: 4,
            fill: options.color
          })
        );
      }
      if (options.reference) {
        var ref = options.reference(day) || 0;
        if (ref > 0) {
          var refY = baseline - (ref / maxValue) * 110;
          svg.appendChild(
            svgEl("line", {
              x1: x - 1,
              y1: refY,
              x2: x + barWidth + 1,
              y2: refY,
              stroke: "#f59e0b",
              "stroke-width": 1.5,
              "stroke-dasharray": "3 3"
            })
          );
        }
      }
      svg.appendChild(
        svgEl(
          "text",
          { x: x + barWidth / 2, y: y - 4, "text-anchor": "middle", "font-size": 9, fill: "#334155" },
          value > 0 ? String(value) : ""
        )
      );
      svg.appendChild(
        svgEl(
          "text",
          { x: x + barWidth / 2, y: baseline + 14, "text-anchor": "middle", "font-size": 9, fill: "#64748b" },
          shortDate(day.date)
        )
      );
    });
    container.replaceChildren(svg);
  }

  function distanceText(distances) {
    var parts = [];
    ["run", "walk", "cycle"].forEach(function (typeKey) {
      if (distances && distances[typeKey] !== null && distances[typeKey] !== undefined) {
        parts.push(EXERCISE_TYPES[typeKey].label + " " + formatKm(distances[typeKey]) + " 公里");
      }
    });
    return parts.join(" / ");
  }

  function renderStats(data) {
    els.statsRange.textContent =
      data.start + " 至 " + data.end + "（今天与前 6 天，按北京时间）";
    els.statGoalDays.textContent = data.summary.goal_days + " 天";
    els.statExerciseDays.textContent = data.summary.exercise_days + " 天";
    els.statWaterTotal.textContent = data.summary.water_total + " ml";
    els.statExerciseMinutes.textContent = data.summary.exercise_minutes + " 分钟";

    buildBarChart(
      els.waterChart,
      data.days,
      function (day) {
        return day.water_total;
      },
      {
        label: "最近 7 天每日饮水柱状图，虚线为当天目标",
        color: "#3b82f6",
        reference: function (day) {
          return day.goal;
        }
      }
    );
    buildBarChart(
      els.exerciseChart,
      data.days,
      function (day) {
        return day.exercise_minutes;
      },
      { label: "最近 7 天每日运动分钟柱状图", color: "#22c55e" }
    );

    els.statsTable.replaceChildren();
    data.days.forEach(function (day) {
      var tr = document.createElement("tr");
      if (day.date === todayKey()) tr.className = "today-row";
      var cells = [
        shortDate(day.date) + " " + weekdayOf(day.date),
        day.water_total + " ml",
        day.goal + " ml",
        day.percent + "%",
        day.exercise_minutes + " 分钟",
        distanceText(day.distances) || "—"
      ];
      cells.forEach(function (text) {
        var td = document.createElement("td");
        td.textContent = text;
        tr.appendChild(td);
      });
      els.statsTable.appendChild(tr);
    });
  }

  function renderStatsError() {
    els.statsRange.textContent = "暂时读不到统计（连接失败），稍后重试。";
    els.statsRange.classList.add("error-text");
    els.statGoalDays.textContent = "—";
    els.statExerciseDays.textContent = "—";
    els.statWaterTotal.textContent = "—";
    els.statExerciseMinutes.textContent = "—";
    els.waterChart.replaceChildren();
    els.exerciseChart.replaceChildren();
    els.statsTable.replaceChildren();
  }

  function loadStats() {
    return request("GET", "/api/stats?days=7")
      .then(function (data) {
        els.statsRange.classList.remove("error-text");
        renderStats(data);
      })
      .catch(function () {
        renderStatsError();
      });
  }

  function submitAuth(path) {
    var username = els.authUsername.value.trim();
    var password = els.authPassword.value;
    if (username.length < 2 || username.length > 20) {
      showAuthError("用户名需为 2–20 个字符。");
      els.authUsername.focus();
      return;
    }
    if (password.length < 6) {
      showAuthError("密码至少 6 位。");
      els.authPassword.focus();
      return;
    }
    els.loginBtn.disabled = true;
    els.registerBtn.disabled = true;
    request("POST", path, { username: username, password: password })
      .then(function (data) {
        showApp(data.user);
        els.authPassword.value = "";
        loadDay(state.date || todayKey());
      })
      .catch(function (error) {
        showAuthError(
          error.offline ? "连接服务端失败：请先运行 python server/app.py。" : error.message
        );
      })
      .finally(function () {
        els.loginBtn.disabled = false;
        els.registerBtn.disabled = false;
      });
  }

  function boot() {
    request("GET", "/api/me")
      .then(function (data) {
        if (data.authenticated) {
          showApp(data.user);
          loadDay(state.date);
        } else {
          clearLastUser();
          showAuth();
        }
      })
      .catch(function (error) {
        var last = readLastUser();
        if (last) {
          // 离线时保留上次的账号界面，但明确显示“看不到记录”，不显示 0。
          showApp(last);
          renderOffline(error.offline ? connectionFailureText() : error.message);
          renderStatsError();
          return;
        }
        showAuth(
          error.offline ? "连接服务端失败：请先运行 python server/app.py。" : error.message
        );
      });
  }

  var AI_MAX_BYTES = 5 * 1024 * 1024;
  var ai = { dataUrl: "", token: 0 };

  function setAiError(message) {
    els.aiError.textContent = message || "";
    els.aiError.hidden = !message;
  }

  function setDraftError(message) {
    els.draftError.textContent = message || "";
    els.draftError.hidden = !message;
  }

  function resetAi() {
    ai.dataUrl = "";
    ai.token += 1;
    els.imageInput.value = "";
    els.imagePreview.hidden = true;
    els.imagePreview.removeAttribute("src");
    els.recognizeBtn.disabled = true;
    els.aiDraft.hidden = true;
    els.confirmDraft.disabled = false;
    setAiError("");
    setDraftError("");
  }

  function syncDraftDistance() {
    var type = EXERCISE_TYPES[els.draftType.value];
    var needs = Boolean(type && type.distance);
    els.draftKmField.hidden = !needs;
    if (!needs) els.draftKm.value = "";
  }

  function readImageFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve(String(reader.result));
      };
      reader.onerror = function () {
        reject(new Error("读取图片失败"));
      };
      reader.readAsDataURL(file);
    });
  }

  function renderDraft(draft) {
    els.aiDraft.hidden = false;
    var notes = [];
    if (!draft.is_exercise_record) {
      notes.push("未识别为运动记录，可以取消后手动录入。");
    }
    if (draft.record_date && draft.record_date !== state.date) {
      notes.push("将保存到图片日期 " + draft.record_date + "。");
    }
    if (draft.missing_fields && draft.missing_fields.length) {
      notes.push("需要补充或确认：" + draft.missing_fields.join("、") + "。");
    }
    notes = notes.concat(draft.warnings || []);
    els.aiWarnings.textContent = notes.join(" ");

    if (draft.exercise_type) els.draftType.value = draft.exercise_type;
    els.draftDate.value = draft.record_date || state.date;
    els.draftMinutes.value = draft.duration_minutes != null ? draft.duration_minutes : "";
    els.draftKm.value = draft.distance_km != null ? draft.distance_km : "";
    syncDraftDistance();
    els.confirmDraft.disabled = !draft.is_exercise_record;
    setDraftError("");
  }

  function initImageInput() {
    els.imageInput.addEventListener("change", function () {
      var file = els.imageInput.files && els.imageInput.files[0];
      if (!file) {
        resetAi();
        return;
      }
      if (file.size > AI_MAX_BYTES) {
        resetAi();
        setAiError("图片超过 5MB，请压缩后再试。");
        return;
      }
      readImageFile(file)
        .then(function (url) {
          ai.dataUrl = url;
          els.imagePreview.src = url;
          els.imagePreview.hidden = false;
          els.recognizeBtn.disabled = false;
          els.aiDraft.hidden = true;
          setAiError("");
        })
        .catch(function (error) {
          setAiError(error.message);
        });
    });

    els.recognizeBtn.addEventListener("click", function () {
      if (!ai.dataUrl) return;
      var token = ++ai.token;
      els.recognizeBtn.disabled = true;
      setAiError("");
      request("POST", "/api/ai/image", { image: ai.dataUrl })
        .then(function (data) {
          if (token !== ai.token) return;
          renderDraft(data.draft);
        })
        .catch(function (error) {
          if (token !== ai.token) return;
          if (error.unauthorized) {
            showAuth("登录已过期，请重新登录。");
            return;
          }
          setAiError(error.message);
        })
        .finally(function () {
          els.recognizeBtn.disabled = false;
        });
    });

    els.draftType.addEventListener("change", syncDraftDistance);

    els.cancelDraft.addEventListener("click", resetAi);

    els.confirmDraft.addEventListener("click", function () {
      setDraftError("");
      var typeKey = els.draftType.value;
      var type = EXERCISE_TYPES[typeKey];
      if (!type) {
        setDraftError("请选择运动类型。");
        return;
      }
      var date = els.draftDate.value;
      if (!parseDateKey(date) || date > todayKey()) {
        setDraftError("请选择不晚于今天的日期。");
        return;
      }
      var minutes = parseIntegerInput(els.draftMinutes.value, 1, 1440);
      if (minutes === null) {
        setDraftError("时长必须是 1–1440 的整数分钟。");
        return;
      }
      var km = null;
      if (type.distance) {
        var kmValue = Number(els.draftKm.value);
        if (!(kmValue > 0) || kmValue > 1000) {
          setDraftError("距离必须是大于 0 的公里数。");
          return;
        }
        km = kmValue;
      }
      els.confirmDraft.disabled = true;
      request("POST", "/api/exercise", {
        date: date,
        id: createId(),
        type: typeKey,
        km: km,
        minutes: minutes
      })
        .then(function () {
          resetAi();
          loadDay(state.date);
          showToast("已保存识别后的运动记录");
        })
        .catch(function (error) {
          els.confirmDraft.disabled = false;
          if (error.unauthorized) {
            showAuth("登录已过期，请重新登录。");
            return;
          }
          setDraftError(error.message || "保存失败");
        });
    });
  }

  // ---------------------------------------------------------------- 运动计划
  var planState = { offset: 0, start: "", end: "", items: [], pending: {} };

  function planKey(date, type) {
    return date + "|" + type;
  }

  function weekStartKey(offsetWeeks) {
    var base = Date.parse(todayKey() + "T00:00:00Z");
    var dow = weekdayIndex(todayKey());
    var mondayOffset = (dow + 6) % 7;
    return new Date(base - mondayOffset * 86400000 + offsetWeeks * 7 * 86400000)
      .toISOString()
      .slice(0, 10);
  }

  function renderPlan() {
    els.planList.replaceChildren();
    var byDate = {};
    planState.items.forEach(function (item) {
      (byDate[item.date] = byDate[item.date] || []).push(item);
    });
    var dates = Object.keys(byDate).sort();
    if (!dates.length) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "这一周还没有计划。";
      els.planList.appendChild(empty);
      return;
    }
    dates.forEach(function (date) {
      var day = document.createElement("div");
      day.className = "plan-day";
      var title = document.createElement("div");
      title.className = "plan-day-title";
      title.textContent = shortDate(date) + " " + weekdayOf(date);
      day.appendChild(title);
      byDate[date].forEach(function (item) {
        var row = document.createElement("div");
        row.className = "plan-item";
        var info = document.createElement("span");
        info.className = "plan-progress";
        info.textContent =
          EXERCISE_TYPES[item.type].label +
          " 计划 " +
          item.target_minutes +
          " 分钟 · 已完成 " +
          item.actual_minutes +
          " 分钟";
        var remove = document.createElement("button");
        remove.type = "button";
        remove.className = "btn subtle";
        remove.textContent = "取消安排";
        remove.dataset.date = date;
        remove.dataset.type = item.type;
        remove.setAttribute("aria-label", "取消 " + shortDate(date) + " 的" + EXERCISE_TYPES[item.type].label + "计划");
        row.appendChild(info);
        row.appendChild(remove);
        day.appendChild(row);
      });
      els.planList.appendChild(day);
    });
  }

  function renderPending() {
    var keys = Object.keys(planState.pending);
    els.planPreview.hidden = keys.length === 0;
    els.planPreviewList.replaceChildren();
    keys.sort().forEach(function (key) {
      var parts = key.split("|");
      var minutes = planState.pending[key];
      var li = document.createElement("li");
      var main = document.createElement("div");
      main.className = "record-main";
      var title = document.createElement("span");
      title.className = "record-title";
      title.textContent =
        shortDate(parts[0]) +
        " " +
        EXERCISE_TYPES[parts[1]].label +
        (minutes === null ? "：取消安排" : "：改为 " + minutes + " 分钟");
      var meta = document.createElement("span");
      meta.className = "record-meta";
      meta.textContent = minutes === null ? "保存后删除这条计划" : "保存后写入计划，不影响实际记录";
      main.appendChild(title);
      main.appendChild(meta);
      var undo = document.createElement("button");
      undo.type = "button";
      undo.className = "btn subtle";
      undo.textContent = "移除";
      undo.dataset.key = key;
      li.appendChild(main);
      li.appendChild(undo);
      els.planPreviewList.appendChild(li);
    });
  }

  function loadPlan(offset) {
    planState.offset = offset;
    var start = weekStartKey(offset);
    var end = dateKey(parseDateKey(start) + 6 * 86400000);
    planState.start = start;
    planState.end = end;
    els.planRange.textContent = start + " 至 " + end;
    els.planDate.min = start;
    els.planDate.max = end;
    if (!els.planDate.value) els.planDate.value = start;
    return request("GET", "/api/plan?start=" + start + "&end=" + end)
      .then(function (data) {
        planState.items = data.items;
        renderPlan();
        renderPending();
      })
      .catch(function (error) {
        if (error.unauthorized) return;
        els.planRange.textContent = "暂时读不到计划（连接失败）。";
      });
  }

  function addPending(date, type, minutes) {
    planState.pending[planKey(date, type)] = minutes;
    renderPending();
  }

  function savePlan() {
    var upserts = [];
    var removals = [];
    Object.keys(planState.pending).forEach(function (key) {
      var parts = key.split("|");
      var minutes = planState.pending[key];
      if (minutes === null) {
        removals.push({ date: parts[0], type: parts[1] });
      } else {
        upserts.push({ date: parts[0], exercise_type: parts[1], target_minutes: minutes });
      }
    });
    var tasks = [];
    if (upserts.length) {
      tasks.push(request("PUT", "/api/plan", { items: upserts }));
    }
    removals.forEach(function (item) {
      tasks.push(
        request("POST", "/api/plan/remove", { date: item.date, type: item.type }).catch(function (error) {
          if (error.status !== 404) throw error;
        })
      );
    });
    if (!tasks.length) return Promise.resolve();
    els.planSave.disabled = true;
    return Promise.all(tasks)
      .then(function () {
        planState.pending = {};
        return loadPlan(planState.offset);
      })
      .then(function () {
        showToast("计划已保存");
      })
      .catch(function (error) {
        handleApiError(error, "计划保存失败");
      })
      .finally(function () {
        els.planSave.disabled = false;
      });
  }

  function initPlan() {
    els.planThisWeek.addEventListener("click", function () {
      loadPlan(0);
    });
    els.planNextWeek.addEventListener("click", function () {
      loadPlan(1);
    });

    els.planAdd.addEventListener("click", function () {
      var date = els.planDate.value;
      if (!parseDateKey(date) || date < planState.start || date > planState.end) {
        showToast("请选择本周或下周的日期");
        return;
      }
      var minutes = parseIntegerInput(els.planMinutes.value, 1, 1440);
      if (minutes === null) {
        showToast("计划分钟必须是 1–1440 的整数");
        return;
      }
      addPending(date, els.planType.value, minutes);
      showToast("已加入预览，确认后才会保存");
    });

    els.planList.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-date]");
      if (!button) return;
      addPending(button.dataset.date, button.dataset.type, null);
      showToast("已加入预览：保存后才会取消");
    });

    els.planPreviewList.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-key]");
      if (!button) return;
      delete planState.pending[button.dataset.key];
      renderPending();
    });

    els.planSave.addEventListener("click", savePlan);

    els.planCancel.addEventListener("click", function () {
      planState.pending = {};
      renderPending();
      showToast("已取消，未保存的计划没有变化");
    });

    els.planAiBtn.addEventListener("click", function () {
      var text = els.planText.value.trim();
      els.planAiError.hidden = true;
      if (!text) {
        els.planAiError.textContent = "请先写一段计划要求。";
        els.planAiError.hidden = false;
        return;
      }
      els.planAiBtn.disabled = true;
      request("POST", "/api/ai/plan", { text: text })
        .then(function (data) {
          var draft = data.draft;
          var extra = (draft.questions || []).concat(draft.warnings || []);
          els.planAiQuestions.textContent = extra.join(" ");
          if (!draft.items.length) {
            els.planAiError.textContent = "没有解析出可用安排，请补充星期、项目和分钟。";
            els.planAiError.hidden = false;
            return;
          }
          draft.items.forEach(function (item) {
            addPending(item.date, item.exercise_type, item.target_minutes);
          });
          showToast("已把解析结果放进预览，请核对后保存");
        })
        .catch(function (error) {
          if (error.unauthorized) {
            showAuth("登录已过期，请重新登录。");
            return;
          }
          els.planAiError.textContent = error.message;
          els.planAiError.hidden = false;
        })
        .finally(function () {
          els.planAiBtn.disabled = false;
        });
    });
  }

  function showAttempt(attemptId) {
    state.lastAttempt = attemptId;
    els.attemptIdText.textContent = attemptId;
    els.attemptInfo.hidden = false;
  }

  function saveExerciseEdit(recordId) {
    var record = (state.day && state.day.exercise || []).find(function (item) {
      return item.id === recordId;
    });
    if (!record) return;
    var input = document.getElementById("editMinutes-" + recordId);
    var minutes = parseIntegerInput(input ? input.value : "", 1, 1440);
    if (minutes === null) {
      showToast("时长必须是 1–1440 的整数分钟");
      return;
    }
    var attemptId = "att_" + createId().replace(/^rec_/, "").slice(0, 40);
    var buttons = els.exerciseList.querySelectorAll("button");
    Array.prototype.forEach.call(buttons, function (button) {
      button.disabled = true;
    });
    request("PATCH", "/api/exercise/" + encodeURIComponent(recordId), {
      minutes: minutes,
      baseVersion: record.version,
      attemptId: attemptId
    })
      .then(function (data) {
        state.editingId = null;
        state.editValue = null;
        showAttempt(data.attemptId);
        showToast("已修改为 " + data.record.minutes + " 分钟");
        return reloadDay();
      })
      .catch(function (error) {
        if (error.unauthorized) {
          showAuth("登录已过期，请重新登录。");
          return;
        }
        if (error.status === 409 && error.payload && error.payload.latest) {
          var latest = error.payload.latest;
          record.minutes = latest.minutes;
          record.version = latest.version;
          state.editingId = recordId;
          state.editValue = minutes;
          showAttempt(attemptId);
          showToast("已被其他页面改为 " + latest.minutes + " 分钟，请核对后再保存");
          renderExercise();
          return;
        }
        showToast(error.message || "修改失败");
        renderExercise();
      })
      .finally(function () {
        Array.prototype.forEach.call(buttons, function (button) {
          button.disabled = false;
        });
      });
  }

  function renderDiagnostics(data) {
    els.diagResult.replaceChildren();
    els.diagError.hidden = true;
    if (!data.events.length) {
      els.diagError.textContent = "暂未找到这个编号的记录。";
      els.diagError.hidden = false;
      return;
    }
    data.events.forEach(function (event) {
      var li = document.createElement("li");
      var main = document.createElement("div");
      main.className = "record-main";
      var title = document.createElement("span");
      title.className = "record-title";
      title.textContent = event.action + " · " + event.result;
      var meta = document.createElement("span");
      meta.className = "record-meta";
      var parts = [String(event.at || "").slice(11, 19)];
      if (event.errorCode) parts.push("错误码 " + event.errorCode);
      if (event.recordVersion !== null && event.recordVersion !== undefined) {
        parts.push("版本 " + event.recordVersion);
      }
      if (event.durationMs !== null && event.durationMs !== undefined) {
        parts.push(event.durationMs + " ms");
      }
      meta.textContent = parts.join(" · ");
      main.appendChild(title);
      main.appendChild(meta);
      li.appendChild(main);
      els.diagResult.appendChild(li);
    });
  }

  function initDiagnostics() {
    els.diagBtn.addEventListener("click", function () {
      var attemptId = els.diagInput.value.trim();
      els.diagError.hidden = true;
      els.diagResult.replaceChildren();
      if (!attemptId) {
        els.diagError.textContent = "请输入反馈编号。";
        els.diagError.hidden = false;
        return;
      }
      els.diagBtn.disabled = true;
      request("GET", "/api/diagnostics/" + encodeURIComponent(attemptId))
        .then(renderDiagnostics)
        .catch(function (error) {
          els.diagError.textContent = error.message;
          els.diagError.hidden = false;
        })
        .finally(function () {
          els.diagBtn.disabled = false;
        });
    });

    els.copyAttempt.addEventListener("click", function () {
      if (!state.lastAttempt) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(state.lastAttempt)
          .then(function () {
            showToast("已复制反馈编号");
          })
          .catch(function () {
            showToast("复制失败，请手动选择编号");
          });
      } else {
        showToast("请手动选择编号复制");
      }
    });
  }

  function init() {
    state.date = readDateFromUrl() || todayKey();
    if (state.date > todayKey() || !parseDateKey(state.date)) state.date = todayKey();
    syncDistanceField();
    renderDate();

    els.dateInput.addEventListener("change", function () {
      goToDate(els.dateInput.value);
    });
    els.dateToday.addEventListener("click", function () {
      goToDate(todayKey());
    });
    els.dateYesterday.addEventListener("click", function () {
      goToDate(shiftDateKey(todayKey(), -1));
    });

    els.nicknameForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var value = els.nicknameInput.value.trim();
      if (!value) {
        els.nicknameHint.textContent = "昵称不能为空";
        els.nicknameHint.classList.add("error-text");
        return;
      }
      request("POST", "/api/nickname", { nickname: value })
        .then(function (data) {
          els.nicknameHint.textContent = "昵称已保存到服务端。";
          els.nicknameHint.classList.remove("error-text");
          applyNickname(data.nickname);
          if (state.user) {
            state.user.nickname = data.nickname;
            els.accountLabel.textContent = "账号 " + state.user.username;
          }
          showToast("昵称已保存");
        })
        .catch(function (error) {
          handleApiError(error, "昵称保存失败");
        });
    });

    els.nicknameInput.addEventListener("input", function () {
      if (els.nicknameHint.classList.contains("error-text")) {
        els.nicknameHint.textContent = "昵称会保存到服务端。";
        els.nicknameHint.classList.remove("error-text");
      }
    });

    els.addWater.addEventListener("click", function () {
      addWaterRecord(WATER_STEP);
    });

    els.waterForm.addEventListener("submit", function (event) {
      event.preventDefault();
      clearWaterError();
      var ml = parseIntegerInput(els.waterMl.value, 1, 2000);
      if (ml === null) {
        showWaterError("请输入 1–2000 的整数毫升数。");
        els.waterMl.focus();
        return;
      }
      addWaterRecord(ml).then(function (saved) {
        if (saved) {
          els.waterMl.value = "";
        }
      });
    });

    els.waterMl.addEventListener("input", clearWaterError);

    els.saveGoal.addEventListener("click", function () {
      clearWaterError();
      var goal = parseIntegerInput(els.goalInput.value, 100, 5000);
      if (goal === null) {
        showWaterError("目标必须是 100–5000 的整数。");
        els.goalInput.focus();
        return;
      }
      els.saveGoal.disabled = true;
      request("PUT", "/api/goal", { date: state.date, goal: goal })
        .then(function (data) {
          state.day.goal = data.goal;
          renderDay();
          loadStats();
          showToast("已把这一天的目标设为 " + data.goal + " ml");
        })
        .catch(function (error) {
          handleApiError(error, "目标保存失败");
        })
        .finally(function () {
          els.saveGoal.disabled = false;
        });
    });

    els.goalInput.addEventListener("input", clearWaterError);

    els.waterList.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-action='undo-water']");
      if (!button) return;
      button.disabled = true;
      request("DELETE", "/api/water/" + encodeURIComponent(button.dataset.id))
        .then(function () {
          return reloadDay();
        })
        .then(function () {
          showToast("已撤销一条饮水记录");
        })
        .catch(function (error) {
          button.disabled = false;
          handleApiError(error, "撤销失败");
        });
    });

    els.exerciseType.addEventListener("change", function () {
      syncDistanceField();
      clearExerciseError();
    });
    els.exerciseKm.addEventListener("input", clearExerciseError);
    els.exerciseMinutes.addEventListener("input", clearExerciseError);

    els.exerciseForm.addEventListener("submit", function (event) {
      event.preventDefault();
      clearExerciseError();
      var typeKey = els.exerciseType.value;
      var type = EXERCISE_TYPES[typeKey];
      if (!type) {
        showExerciseError("请选择运动类型。");
        return;
      }
      var km = null;
      if (type.distance) {
        var kmRaw = els.exerciseKm.value.trim();
        if (!/^\d+(\.\d)?$/.test(kmRaw) || Number(kmRaw) <= 0) {
          showExerciseError("请输入大于 0 的公里数，最多一位小数。");
          els.exerciseKm.focus();
          return;
        }
        km = Number(kmRaw);
      }
      var minutesRaw = els.exerciseMinutes.value.trim();
      if (!/^\d+$/.test(minutesRaw) || Number(minutesRaw) <= 0) {
        showExerciseError("请输入大于 0 的整数分钟。");
        els.exerciseMinutes.focus();
        return;
      }

      var submit = els.exerciseForm.querySelector("button[type=submit]");
      submit.disabled = true;
      request("POST", "/api/exercise", {
        date: state.date,
        id: createId(),
        type: typeKey,
        km: type.distance ? km : null,
        minutes: Number(minutesRaw)
      })
        .then(function (data) {
          state.day.exercise.unshift(data.record);
          renderDay();
          loadStats();
          els.exerciseMinutes.value = "";
          if (type.distance) els.exerciseKm.value = "";
          showToast(data.created ? "已记录" + type.label : "这条记录已存在");
        })
        .catch(function (error) {
          handleApiError(error, "保存失败");
        })
        .finally(function () {
          submit.disabled = false;
        });
    });

    els.exerciseList.addEventListener("click", function (event) {
      var editButton = event.target.closest("button[data-action='edit-exercise']");
      if (editButton) {
        state.editingId = editButton.dataset.id;
        state.editValue = null;
        renderExercise();
        return;
      }
      var cancelButton = event.target.closest("button[data-action='cancel-edit']");
      if (cancelButton) {
        state.editingId = null;
        state.editValue = null;
        renderExercise();
        return;
      }
      var saveButton = event.target.closest("button[data-action='save-edit']");
      if (saveButton) {
        saveExerciseEdit(saveButton.dataset.id);
        return;
      }
      var button = event.target.closest("button[data-action='undo-exercise']");
      if (!button) return;
      button.disabled = true;
      request("DELETE", "/api/exercise/" + encodeURIComponent(button.dataset.id))
        .then(function () {
          return reloadDay();
        })
        .then(function () {
          showToast("已撤销一条运动记录");
        })
        .catch(function (error) {
          button.disabled = false;
          handleApiError(error, "撤销失败");
        });
    });

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) reloadDay();
    });

    window.addEventListener("offline", function () {
      setNetStatus("当前离线，暂时看不到记录。联网后再刷新。", true);
    });

    window.addEventListener("online", function () {
      setNetStatus("网络已恢复，正在重新读取…", false);
      reloadDay();
    });

    if (
      "serviceWorker" in navigator &&
      (location.protocol === "https:" ||
        location.hostname === "localhost" ||
        location.hostname === "127.0.0.1")
    ) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js").catch(function () {
          // 注册失败不影响正常使用。
        });
      });
    }

    els.authForm.addEventListener("submit", function (event) {
      event.preventDefault();
      submitAuth("/api/login");
    });

    els.registerBtn.addEventListener("click", function () {
      submitAuth("/api/register");
    });

    els.logoutBtn.addEventListener("click", function () {
      request("POST", "/api/logout")
        .catch(function () {
          // 退出失败也回到登录页，避免残留上一人的界面。
        })
        .finally(function () {
          els.authUsername.value = "";
          els.authPassword.value = "";
          clearLastUser();
          showAuth("已退出登录。");
        });
    });

    initImageInput();
    initPlan();
    initDiagnostics();
    boot();
  }

  init();
})();
