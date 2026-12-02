/* 度支 · 前端逻辑（本地账号 + 记账 + 统计 + 导入） */
(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

  const state = {
    uid: null, user: null, month: "",
    categories: { expense: [], income: [] },
    form: { type: "expense", category: null },
    tx: [], stats: null, preview: [], imageFile: null,
    authMode: "login", bound: false,
  };

  /* ---------------- 工具 ---------------- */
  function money(n) {
    return "¥" + Number(n || 0).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function escAttr(s) { return esc(s).replace(/"/g, "&quot;"); }
  function monthLabel(m) {
    if (!m) return "--";
    const p = m.split("-");
    return p[0] + "年" + parseInt(p[1], 10) + "月";
  }
  function weekday(dateStr) {
    const d = new Date(dateStr + "T00:00:00");
    return WEEK[d.getDay()] || "";
  }
  function currentMonth() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }
  let toastTimer = null;
  function toast(msg, type) {
    const el = $("#toast");
    el.className = "toast show" + (type ? " " + type : "");
    el.innerHTML = (type === "success" ? "✓ " : type === "error" ? "✕ " : "") + esc(msg);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = "toast"; }, 2400);
  }

  /* ---------------- 账号 ---------------- */
  function bindAuth() {
    $$(".auth-tab").forEach((t) =>
      t.addEventListener("click", () => setAuthMode(t.dataset.auth))
    );
    $("#authForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const user = $("#authUser").value.trim();
      const pass = $("#authPass").value;
      const res = state.authMode === "login" ? Store.login(user, pass) : Store.register(user, pass);
      if (!res.ok) { $("#authError").textContent = res.error; return; }
      $("#authError").textContent = "";
      $("#authPass").value = "";
      enterApp(res.user);
    });
  }
  function setAuthMode(mode) {
    state.authMode = mode;
    $$(".auth-tab").forEach((t) => t.classList.toggle("active", t.dataset.auth === mode));
    $("#authIndicator").style.transform = mode === "register" ? "translateX(calc(100% + 4px))" : "translateX(0)";
    $("#authSubmit span").textContent = mode === "register" ? "注 册" : "登 录";
    $("#authPass").setAttribute("autocomplete", mode === "register" ? "new-password" : "current-password");
  }

  function enterApp(user) {
    state.user = user;
    state.uid = user.id;
    $("#authScreen").style.display = "none";
    $("#app").hidden = false;
    const initial = user.username.slice(0, 1).toUpperCase();
    $("#userName").textContent = user.username;
    $("#umName").textContent = user.username;
    $("#userAvatar").textContent = initial;
    $("#umAvatar").textContent = initial;

    state.categories = Store.getCategories();
    if (!state.month) setMonth(currentMonth());
    $("#dateInput").value = Store.todayStr();
    renderCatGrid();

    if (!state.bound) { bindAppEvents(); state.bound = true; }
    switchView("add");
    loadMonth();
  }

  function doLogout() {
    Store.logout();
    state.uid = null; state.user = null; state.tx = []; state.stats = null; state.preview = [];
    state.form = { type: "expense", category: null };
    $("#userMenu").hidden = true;
    $("#app").hidden = true;
    $("#authScreen").style.display = "grid";
    $("#authPass").value = "";
    $("#authError").textContent = "";
    setAuthMode("login");
  }

  /* ---------------- 数据加载 ---------------- */
  function setMonth(m) {
    state.month = m;
    $("#monthLabel").textContent = monthLabel(m);
  }
  function loadMonth() {
    state.tx = Store.listTransactions(state.uid, state.month);
    state.stats = Store.getMonthStats(state.uid, state.month);
    renderAddSummary();
    renderLedger();
    renderStats();
  }
  function shiftMonth(delta) {
    const p = state.month.split("-").map(Number);
    const d = new Date(p[0], p[1] - 1 + delta, 1);
    setMonth(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"));
    loadMonth();
  }

  /* ---------------- 视图切换 ---------------- */
  function switchView(name) {
    $$(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
    $$(".bn-item").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------------- 记账表单 ---------------- */
  function renderCatGrid() {
    const list = state.categories[state.form.type] || [];
    if (!list.some((c) => c.name === state.form.category)) state.form.category = list.length ? list[0].name : null;
    $("#catGrid").innerHTML = list.map((c) =>
      '<button class="cat-chip ' + (c.name === state.form.category ? "active" : "") +
      '" data-cat="' + c.name + '"><span class="cat-emoji">' + c.icon +
      "</span><span>" + c.name + "</span></button>"
    ).join("");
  }
  function switchType(type) {
    state.form.type = type;
    $$(".seg").forEach((s) => s.classList.toggle("active", s.dataset.type === type));
    renderCatGrid();
  }
  function submitTx() {
    const amount = parseFloat($("#amountInput").value);
    const date = $("#dateInput").value;
    const note = $("#noteInput").value.trim();
    const cat = state.form.category;
    if (!amount || amount <= 0) return toast("请输入有效金额", "error");
    if (!cat) return toast("请选择分类", "error");
    if (!date) return toast("请选择日期", "error");

    Store.addTransaction(state.uid, { date, type: state.form.type, category: cat, amount, note });
    toast("已保存 " + money(amount), "success");
    $("#amountInput").value = "";
    $("#noteInput").value = "";
    $("#amountInput").focus();

    const dateMonth = date.slice(0, 7);
    if (dateMonth !== state.month) setMonth(dateMonth);
    loadMonth();
  }

  /* ---------------- 概览 ---------------- */
  function renderAddSummary() {
    const s = state.stats;
    $("#addSummary").innerHTML =
      '<div class="ss-item gold"><span>本月支出</span><b class="exp">' + money(s.total_expense) + "</b></div>" +
      '<div class="ss-item"><span>本月收入</span><b class="inc">' + money(s.total_income) + "</b></div>" +
      '<div class="ss-item plain"><span>结余</span><b>' + money(s.balance) + "</b></div>";
  }

  /* ---------------- 明细 ---------------- */
  function renderLedger() {
    const s = state.stats;
    $("#ledgerSummary").innerHTML =
      '<div class="ls-item"><span>本月支出</span><b class="expense">' + money(s.total_expense) + "</b></div>" +
      '<div class="ls-item"><span>本月收入</span><b class="income">' + money(s.total_income) + "</b></div>" +
      '<div class="ls-item"><span>本月结余</span><b>' + money(s.balance) + "</b></div>" +
      '<div class="ls-item"><span>记录笔数</span><b>' + s.count + " 笔</b></div>";

    const box = $("#ledgerList");
    if (!state.tx.length) {
      box.innerHTML = '<div class="empty-state"><div class="es-icon">册</div><p>本月还没有记录，去「记账」记一笔吧</p></div>';
      return;
    }
    const groups = {}, order = [];
    state.tx.forEach((t) => {
      if (!groups[t.date]) { groups[t.date] = []; order.push(t.date); }
      groups[t.date].push(t);
    });

    box.innerHTML = order.map((date) => {
      const list = groups[date];
      const exp = list.filter((t) => t.type === "expense").reduce((a, b) => a + b.amount, 0);
      const inc = list.filter((t) => t.type === "income").reduce((a, b) => a + b.amount, 0);
      const p = date.split("-");
      const rows = list.map((t) =>
        '<div class="tx-row" data-id="' + t.id + '">' +
        '<div class="tx-emoji">' + Store.iconOf(t.category) + "</div>" +
        '<div class="tx-main"><div class="tx-cat">' + esc(t.category) + "</div>" +
        (t.note ? '<div class="tx-note">' + esc(t.note) + "</div>" : "") + "</div>" +
        '<div class="tx-amt ' + t.type + '">' + (t.type === "income" ? "+" : "-") + money(t.amount) + "</div>" +
        '<button class="tx-del" data-del="' + t.id + '">✕</button></div>'
      ).join("");
      return '<div class="day-group"><div class="day-head"><div class="day-date">' +
        '<span class="dd-num">' + parseInt(p[1], 10) + "月" + parseInt(p[2], 10) + "日</span>" +
        '<span class="dd-week">' + weekday(date) + '</span></div><div class="day-sub">' +
        (exp ? '<span class="exp">支出 ' + money(exp) + "</span>" : "") +
        (inc ? '<span class="inc">收入 ' + money(inc) + "</span>" : "") +
        "</div></div>" + rows + "</div>";
    }).join("");
  }

  /* ---------------- 统计 ---------------- */
  function renderStats() {
    const s = state.stats;
    const incomeCount = state.tx.filter((t) => t.type === "income").length;
    function kpi(label, val, sub, dot) {
      return '<div class="kpi-card"><div class="k-label"><span class="k-dot" style="background:' + dot +
        '"></span>' + label + '</div><div class="k-val">' + val + '</div><div class="k-sub">' + sub + "</div></div>";
    }
    $("#kpiGrid").innerHTML =
      kpi("总支出", money(s.total_expense), "共 " + s.count + " 笔记录", "#E3C88F") +
      kpi("总收入", money(s.total_income), "共 " + incomeCount + " 笔收入", "#34D399") +
      kpi("本月结余", money(s.balance), "收入 − 支出", "#8FE3C0") +
      kpi("日均支出", money(s.daily_avg_expense), "记账 " + s.record_days + " / " + s.day_count + " 天", "#BFA36B");

    const expItems = (s.expense_breakdown || []).map((x) => ({
      name: x.category, value: x.amount, percent: x.percent, color: Store.colorOf(x.category),
    }));
    Charts.donut($("#donutChart"), expItems, { centerLabel: "总支出", centerValue: money(s.total_expense), emptyText: "本月暂无支出" });
    Charts.ranking($("#rankChart"), expItems, { emptyText: "本月暂无支出" });
    Charts.donut($("#incomeChart"), [
      { name: "支出", value: s.total_expense, color: "#E3C88F" },
      { name: "收入", value: s.total_income, color: "#34D399" },
    ], { centerLabel: "结余", centerValue: money(s.balance), emptyText: "本月暂无收支" });

    const p = state.month.split("-").map(Number);
    const days = new Date(p[0], p[1], 0).getDate();
    const map = {};
    (s.daily || []).forEach((d) => (map[d.date] = d.expense));
    const arr = [];
    for (let d = 1; d <= days; d++) {
      arr.push({ label: String(d), value: map[state.month + "-" + String(d).padStart(2, "0")] || 0 });
    }
    Charts.trend($("#trendChart"), arr, { emptyText: "本月暂无支出" });
  }

  /* ---------------- 导入 ---------------- */
  function switchImportMode(mode) {
    $$(".imp-tab").forEach((t) => t.classList.toggle("active", t.dataset.mode === mode));
    $$(".import-panel").forEach((p) => p.classList.toggle("active", p.id === "panel-" + mode));
  }
  function catOptions(type, current) {
    const list = state.categories[type] || [];
    let opts = list.map((c) =>
      '<option value="' + c.name + '" ' + (c.name === current ? "selected" : "") + ">" + c.icon + " " + c.name + "</option>"
    ).join("");
    if (current && !list.some((c) => c.name === current))
      opts = '<option value="' + current + '" selected>' + current + "</option>" + opts;
    return opts;
  }
  function renderPreview() {
    const section = $("#previewSection");
    if (!state.preview.length) { section.hidden = true; return; }
    section.hidden = false;
$("#previewTable").innerHTML = state.preview.map((p, i) => {
      const sel = p.selected ? "checked" : "";
      const typeExp = p.type === "expense" ? "selected" : "";
      const typeInc = p.type === "income" ? "selected" : "";
      const invalid = p.valid ? "" : "invalid";
      return '<div class="preview-row ' + invalid + '" data-i="' + i + '">' +
        '<div class="pv-top">' +
        '<input type="checkbox" class="pv-check" ' + sel + ' data-act="sel">' +
        '<span class="pv-emoji">' + Store.iconOf(p.category) + "</span>" +
        '<select class="pv-type" data-act="type">' +
        '<option value="expense" ' + typeExp + ">支出</option>" +
        '<option value="income" ' + typeInc + ">收入</option></select>" +
        '<input type="number" class="pv-amt" step="0.01" value="' + (p.amount || "") + '" data-act="amt">' +
        '<button class="pv-del" data-act="del">✕</button></div>' +
        '<div class="pv-bottom">' +
        '<input type="date" class="pv-date" value="' + (p.date || "") + '" data-act="date">' +
        '<select class="pv-cat" data-act="cat">' + catOptions(p.type, p.category) + "</select>" +
        '<input type="text" class="pv-note" value="' + escAttr(p.note) + '" data-act="note" placeholder="备注"></div>' +
        "</div>";
    }).join("");
    refreshPreviewMeta();
  }
  function refreshPreviewMeta() {
    let validCount = 0;
    state.preview.forEach((p, i) => {
      p.valid = !!(p.date && p.amount > 0 && p.category);
      if (p.selected && p.valid) validCount++;
      const row = $('#previewTable .preview-row[data-i="' + i + '"]');
      if (row) row.classList.toggle("invalid", !p.valid);
    });
    $("#previewCount").textContent = "共 " + state.preview.length + " 条 · 已选 " + validCount + " 条";
  }
  function parseAndPreview(text) {
    if (!text || !text.trim()) return toast("请先输入要解析的内容", "error");
    const items = Store.parseText(text);
    if (!items.length) return toast("未识别到记录，请检查格式", "error");
    state.preview = items.map((it) => Object.assign({}, it, { selected: it.valid }));
    renderPreview();
    toast("解析完成 " + items.length + " 条，请核对后导入", "success");
    $("#previewSection").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function commitPreview() {
    const items = state.preview.filter((p) => p.selected && p.valid)
      .map((p) => ({ date: p.date, type: p.type, category: p.category, amount: p.amount, note: p.note }));
    if (!items.length) return toast("没有可导入的有效记录", "error");
    const n = Store.addBatch(state.uid, items);
    toast("成功导入 " + n + " 条", "success");
    state.preview = [];
    $("#previewSection").hidden = true;
    $("#importText").value = "";
    loadMonth();
  }

  function bindPreviewEvents() {
    $("#previewTable").addEventListener("change", (e) => {
      const row = e.target.closest(".preview-row");
      if (!row) return;
      const i = +row.dataset.i;
      const act = e.target.dataset.act;
      const p = state.preview[i];
      if (!p) return;
      if (act === "sel") p.selected = e.target.checked;
      else if (act === "date") p.date = e.target.value;
      else if (act === "amt") p.amount = parseFloat(e.target.value) || 0;
      else if (act === "note") p.note = e.target.value;
      else if (act === "cat") {
        p.category = e.target.value;
        const em = row.querySelector(".pv-emoji");
        if (em) em.textContent = Store.iconOf(p.category);
      } else if (act === "type") {
        p.type = e.target.value;
        const list = state.categories[p.type] || [];
        if (!list.some((c) => c.name === p.category)) p.category = list.length ? list[0].name : p.category;
        renderPreview();
        return;
      }
      refreshPreviewMeta();
    });
    $("#previewTable").addEventListener("click", (e) => {
      if (e.target.dataset.act !== "del") return;
      const row = e.target.closest(".preview-row");
      state.preview.splice(+row.dataset.i, 1);
      renderPreview();
    });
  }

  async function runOCR() {
    if (!state.imageFile) return toast("请先上传图片", "error");
    if (typeof Tesseract === "undefined") return toast("OCR 引擎未加载，请联网后重试", "error");
    const bar = $("#ocrProgress .bar i"), status = $("#ocrStatus");
    $("#ocrProgress").hidden = false;
    bar.style.width = "3%";
    status.textContent = "加载识别引擎…";
    try {
      const res = await Tesseract.recognize(state.imageFile, "chi_sim+eng", {
        logger: (m) => {
          if (m.status === "recognizing text") {
            const p = Math.round(m.progress * 100);
            bar.style.width = p + "%";
            status.textContent = "识别中… " + p + "%";
          } else if (m.status) status.textContent = m.status;
        },
      });
      bar.style.width = "100%";
      status.textContent = "识别完成";
      const text = (res.data.text || "").trim();
      if (!text) return toast("未识别到文字，请换一张更清晰的图片", "error");
      $("#importText").value = text;
      switchImportMode("text");
      toast("识别完成，正在解析…", "success");
      parseAndPreview(text);
    } catch (err) {
      toast("识别失败：" + (err.message || "请重试"), "error");
    } finally {
      setTimeout(() => ($("#ocrProgress").hidden = true), 1200);
    }
  }
  function readTextFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result;
      $("#importText").value = text;
      switchImportMode("text");
      parseAndPreview(text);
    };
    reader.readAsText(file, "utf-8");
  }
  function showImagePreview(file) {
    state.imageFile = file;
    const img = $("#imagePreview");
    img.src = URL.createObjectURL(file);
    img.classList.add("show");
  }

  /* ---------------- 事件绑定 ---------------- */
  function bindAppEvents() {
    $$(".bn-item").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));
    $("#prevMonth").addEventListener("click", () => shiftMonth(-1));
    $("#nextMonth").addEventListener("click", () => shiftMonth(1));

    $$(".seg").forEach((s) => s.addEventListener("click", () => switchType(s.dataset.type)));
    $("#catGrid").addEventListener("click", (e) => {
      const chip = e.target.closest(".cat-chip");
      if (!chip) return;
      state.form.category = chip.dataset.cat;
      renderCatGrid();
    });
    $("#submitBtn").addEventListener("click", submitTx);
    $("#amountInput").addEventListener("keydown", (e) => { if (e.key === "Enter") submitTx(); });

    $("#ledgerList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-del]");
      if (!btn) return;
      if (!confirm("确定删除这条记录吗？")) return;
      Store.deleteTransaction(state.uid, btn.dataset.del);
      toast("已删除", "success");
      loadMonth();
    });

    $$(".imp-tab").forEach((t) => t.addEventListener("click", () => switchImportMode(t.dataset.mode)));
    $("#sampleBtn").addEventListener("click", () => {
      $("#importText").value =
        "11-28 食堂 午餐 25\n2026-11-27 购物 淘宝买鞋 189.5元\n11月26日 夜宵 烧烤 40\n11/25 交通 地铁 6\n收入 生活费 2000 11-01\n+150 兼职 家教\n零食 奶茶 15 11-24\n交话费 50\n打车 23";
    });
    $("#parseTextBtn").addEventListener("click", () => parseAndPreview($("#importText").value));

    const imgDrop = $("#imageDrop"), imgInput = $("#imageInput");
    imgDrop.addEventListener("click", () => imgInput.click());
    imgInput.addEventListener("change", (e) => { if (e.target.files[0]) showImagePreview(e.target.files[0]); });
    ["dragover", "dragenter"].forEach((ev) => imgDrop.addEventListener(ev, (e) => { e.preventDefault(); imgDrop.classList.add("drag"); }));
    ["dragleave", "drop"].forEach((ev) => imgDrop.addEventListener(ev, (e) => { e.preventDefault(); imgDrop.classList.remove("drag"); }));
    imgDrop.addEventListener("drop", (e) => {
      const f = e.dataTransfer.files[0];
      if (f && f.type.startsWith("image/")) showImagePreview(f);
    });
    $("#ocrBtn").addEventListener("click", runOCR);

    const fileDrop = $("#fileDrop"), fileInput = $("#fileInput");
    fileDrop.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", (e) => { if (e.target.files[0]) readTextFile(e.target.files[0]); });
    ["dragover", "dragenter"].forEach((ev) => fileDrop.addEventListener(ev, (e) => { e.preventDefault(); fileDrop.classList.add("drag"); }));
    ["dragleave", "drop"].forEach((ev) => fileDrop.addEventListener(ev, (e) => { e.preventDefault(); fileDrop.classList.remove("drag"); }));
    fileDrop.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) readTextFile(f); });

    bindPreviewEvents();
    $("#commitBtn").addEventListener("click", commitPreview);
    $("#clearPreviewBtn").addEventListener("click", () => { state.preview = []; $("#previewSection").hidden = true; });

    $("#userChip").addEventListener("click", (e) => { e.stopPropagation(); $("#userMenu").hidden = !$("#userMenu").hidden; });
    $("#logoutBtn").addEventListener("click", doLogout);
    document.addEventListener("click", (e) => {
      if ($("#userMenu").hidden) return;
      if (e.target.closest("#userMenu") || e.target.closest("#userChip")) return;
      $("#userMenu").hidden = true;
    });
  }

  /* ---------------- 启动 ---------------- */
  document.addEventListener("DOMContentLoaded", function () {
    bindAuth();
    setAuthMode("login");
    const u = Store.currentUser();
    if (u) enterApp(u);
  });
})();