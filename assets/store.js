/* 度支 · 本地数据层（账号 / 交易 / 统计 / 解析），基于 localStorage */
(function (global) {
  "use strict";

  const USERS_KEY = "duzhi_users_v1";
  const SESSION_KEY = "duzhi_session_v1";
  const TX_PREFIX = "duzhi_tx_v1_";

  /* ---------------- 分类体系 ---------------- */
  const EXPENSE = [
    { name: "食堂", icon: "🍚", color: "#34D399", keywords: ["食堂", "早餐", "午餐", "晚餐", "三餐", "餐厅", "饭堂", "盖饭", "拌饭", "拉面", "米线"] },
    { name: "购物", icon: "🛍️", color: "#E3C88F", keywords: ["购物", "买东西", "淘宝", "京东", "网购", "商场", "拼多多", "衣服", "鞋"] },
    { name: "零食", icon: "🍪", color: "#7FC8A9", keywords: ["零食", "薯片", "饼干", "饮料", "奶茶", "可乐", "巧克力", "面包"] },
    { name: "加餐", icon: "🍗", color: "#C9A96A", keywords: ["加餐", "小吃", "鸡蛋", "水果", "烤肠"] },
    { name: "夜宵", icon: "🌙", color: "#5FB3A1", keywords: ["夜宵", "宵夜", "烧烤", "炸鸡", "麻辣烫"] },
    { name: "娱乐", icon: "🎮", color: "#A8D5BA", keywords: ["娱乐", "游戏", "电影", "KTV", "唱歌", "演出", "门票", "剧本杀"] },
    { name: "书本", icon: "📚", color: "#D4B483", keywords: ["书本", "书", "教材", "文具", "学习资料", "打印", "资料", "笔记本", "习题"] },
    { name: "交通", icon: "🚌", color: "#4F9E8A", keywords: ["交通", "公交", "地铁", "打车", "高铁", "火车", "共享单车", "出行", "滴滴", "车费"] },
    { name: "日用", icon: "🧻", color: "#BFA36B", keywords: ["日用", "日用品", "纸巾", "洗护", "生活用品", "牙膏", "洗发水", "毛巾"] },
    { name: "医疗", icon: "💊", color: "#8FB0A0", keywords: ["医疗", "药", "医院", "看病", "体检", "挂号", "感冒"] },
    { name: "水电", icon: "💡", color: "#6BA292", keywords: ["水电", "电费", "水费"] },
    { name: "网费", icon: "🌐", color: "#9FBFAE", keywords: ["网费", "话费", "流量", "宽带", "充值"] },
    { name: "快递", icon: "📦", color: "#C2A878", keywords: ["快递", "邮费", "寄件"] },
    { name: "洗衣", icon: "🧺", color: "#A3C4B5", keywords: ["洗衣", "洗衣服", "干洗"] },
    { name: "其他", icon: "📌", color: "#8A9A90", keywords: ["其他", "其它"] },
  ];
  const INCOME = [
    { name: "生活费", icon: "💰", color: "#34D399", keywords: ["生活费"] },
    { name: "奖学金", icon: "🏆", color: "#E3C88F", keywords: ["奖学金"] },
    { name: "兼职", icon: "💼", color: "#5FB3A1", keywords: ["兼职", "打工", "工资", "实习"] },
    { name: "红包", icon: "🧧", color: "#C9A96A", keywords: ["红包"] },
    { name: "其他收入", icon: "✨", color: "#8A9A90", keywords: ["其他收入"] },
  ];
  const ICON_MAP = {};
  const COLOR_MAP = {};
  [...EXPENSE, ...INCOME].forEach((c) => {
    ICON_MAP[c.name] = c.icon;
    COLOR_MAP[c.name] = c.color;
  });

  const INCOME_KEYWORDS = ["收入", "生活费", "奖学金", "兼职", "打工", "工资", "实习", "红包", "进账", "入账", "退款", "报销", "赚"];

  function getCategories() {
    return {
      expense: EXPENSE.map((c) => ({ name: c.name, icon: c.icon, color: c.color })),
      income: INCOME.map((c) => ({ name: c.name, icon: c.icon, color: c.color })),
    };
  }
  function iconOf(name) { return ICON_MAP[name] || "📌"; }
  function colorOf(name) { return COLOR_MAP[name] || "#34D399"; }

  /* ---------------- 存储工具 ---------------- */
  function readJSON(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------------- 本地账号 ---------------- */
  function simpleHash(str) {
    let h = 0x811c9dc5;
    let h2 = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    for (let i = str.length - 1; i >= 0; i--) {
      h2 ^= str.charCodeAt(i) * 31;
      h2 = Math.imul(h2, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
  }
  function makeSalt() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
  function hashPassword(pw, salt) {
    let x = salt + "::" + pw + "::duzhi";
    for (let i = 0; i < 5; i++) x = simpleHash(x + salt);
    return x;
  }
  function getUsers() { return readJSON(USERS_KEY, []); }
  function saveUsers(u) { return writeJSON(USERS_KEY, u); }
  function findUserByName(name) {
    const n = String(name || "").trim().toLowerCase();
    return getUsers().find((u) => u.username.toLowerCase() === n);
  }
  function publicUser(u) { return { id: u.id, username: u.username, createdAt: u.createdAt }; }
  function setSession(id) { localStorage.setItem(SESSION_KEY, id); }

  function register(username, password) {
    username = String(username || "").trim();
    password = String(password || "");
    if (username.length < 2) return { ok: false, error: "用户名至少 2 个字符" };
    if (username.length > 20) return { ok: false, error: "用户名不超过 20 个字符" };
    if (password.length < 4) return { ok: false, error: "密码至少 4 位" };
    if (findUserByName(username)) return { ok: false, error: "该用户名已被注册" };
    const salt = makeSalt();
    const user = {
      id: "u_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      username,
      salt,
      pass: hashPassword(password, salt),
      createdAt: new Date().toISOString(),
    };
    const users = getUsers();
    users.push(user);
    saveUsers(users);
    setSession(user.id);
    return { ok: true, user: publicUser(user) };
  }

  function login(username, password) {
    username = String(username || "").trim();
    const user = findUserByName(username);
    if (!user) return { ok: false, error: "用户名不存在" };
    if (user.pass !== hashPassword(String(password || ""), user.salt)) return { ok: false, error: "密码错误" };
    setSession(user.id);
    return { ok: true, user: publicUser(user) };
  }

  function logout() { localStorage.removeItem(SESSION_KEY); }
  function currentUser() {
    const id = localStorage.getItem(SESSION_KEY);
    if (!id) return null;
    const u = getUsers().find((x) => x.id === id);
    return u ? publicUser(u) : null;
  }

  /* ---------------- 交易数据（按账号隔离） ---------------- */
  function txKey(uid) { return TX_PREFIX + uid; }
  function allTx(uid) { return readJSON(txKey(uid), []); }
  function saveTx(uid, list) { writeJSON(txKey(uid), list); }
  function nowISO() { return new Date().toISOString(); }

  function addTransaction(uid, tx) {
    const list = allTx(uid);
    const item = {
      id: "t_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      date: tx.date,
      type: tx.type,
      category: tx.category,
      amount: Math.round(Number(tx.amount) * 100) / 100,
      note: tx.note || "",
      createdAt: nowISO(),
    };
    list.push(item);
    saveTx(uid, list);
    return item;
  }
  function addBatch(uid, items) {
    const list = allTx(uid);
    let n = 0;
    items.forEach((tx) => {
      list.push({
        id: "t_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + n,
        date: tx.date,
        type: tx.type,
        category: tx.category,
        amount: Math.round(Number(tx.amount) * 100) / 100,
        note: tx.note || "",
        createdAt: nowISO(),
      });
      n++;
    });
    saveTx(uid, list);
    return n;
  }
  function updateTransaction(uid, id, tx) {
    const list = allTx(uid);
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) {
      list[i] = Object.assign({}, list[i], {
        date: tx.date, type: tx.type, category: tx.category,
        amount: Math.round(Number(tx.amount) * 100) / 100, note: tx.note || "",
      });
      saveTx(uid, list);
    }
  }
  function deleteTransaction(uid, id) {
    saveTx(uid, allTx(uid).filter((x) => x.id !== id));
  }
  function listTransactions(uid, month) {
    let list = allTx(uid);
    if (month) list = list.filter((t) => t.date.slice(0, 7) === month);
    list.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));
    return list;
  }
  function months(uid) {
    const set = {};
    allTx(uid).forEach((t) => { if (t.date) set[t.date.slice(0, 7)] = 1; });
    return Object.keys(set).sort().reverse();
  }

  /* ---------------- 月度统计 ---------------- */
  function daysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }
  function getMonthStats(uid, month) {
    const rows = allTx(uid).filter((t) => t.date.slice(0, 7) === month);
    let totalExpense = 0, totalIncome = 0;
    const expByCat = {}, incByCat = {}, daily = {};

    rows.forEach((r) => {
      const amt = Number(r.amount) || 0;
      if (!daily[r.date]) daily[r.date] = { expense: 0, income: 0 };
      if (r.type === "income") {
        totalIncome += amt;
        incByCat[r.category] = (incByCat[r.category] || 0) + amt;
        daily[r.date].income += amt;
      } else {
        totalExpense += amt;
        expByCat[r.category] = (expByCat[r.category] || 0) + amt;
        daily[r.date].expense += amt;
      }
    });

    function breakdown(byCat, total) {
      const items = Object.keys(byCat).map((cat) => ({
        category: cat,
        amount: Math.round(byCat[cat] * 100) / 100,
        percent: total > 0 ? Math.round((byCat[cat] / total) * 1000) / 10 : 0,
      }));
      items.sort((a, b) => b.amount - a.amount);
      return items;
    }

    const parts = month.split("-");
    const year = parseInt(parts[0], 10);
    const mon = parseInt(parts[1], 10);
    const dayCount = year && mon ? daysInMonth(year, mon) : 30;
    const recordDays = Object.keys(daily).filter((d) => daily[d].expense > 0 || daily[d].income > 0).length;
    const dailyList = Object.keys(daily).sort().map((d) => ({
      date: d,
      expense: Math.round(daily[d].expense * 100) / 100,
      income: Math.round(daily[d].income * 100) / 100,
    }));

    return {
      month,
      total_expense: Math.round(totalExpense * 100) / 100,
      total_income: Math.round(totalIncome * 100) / 100,
      balance: Math.round((totalIncome - totalExpense) * 100) / 100,
      count: rows.length,
      record_days: recordDays,
      day_count: dayCount,
      daily_avg_expense: dayCount ? Math.round((totalExpense / dayCount) * 100) / 100 : 0,
      expense_breakdown: breakdown(expByCat, totalExpense),
      income_breakdown: breakdown(incByCat, totalIncome),
      daily: dailyList,
    };
  }

  /* ---------------- 文本解析（由 Python 版移植） ---------------- */
  const DATE_FULL = /(\d{4})\s*[-/年]\s*(\d{1,2})\s*[-/月]\s*(\d{1,2})\s*[日号]?/;
  const DATE_MD = /(?<!\d)(\d{1,2})\s*[-/月]\s*(\d{1,2})\s*[日号]?(?!\d)/;
  const AMOUNT_UNIT = /[¥￥]?\s*(\d+(?:\.\d{1,2})?)\s*(?:元|块|rmb|RMB)/;
  const AMOUNT_SIGN = /[¥￥]\s*(\d+(?:\.\d{1,2})?)/;
  const NUMBER = /(\d+(?:\.\d{1,2})?)/g;

  function pad2(n) { return String(n).padStart(2, "0"); }
  function todayStr() {
    const d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function extractDate(line) {
    let m = line.match(DATE_FULL);
    if (m) {
      const y = +m[1], mo = +m[2], d = +m[3];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31)
        return { date: y + "-" + pad2(mo) + "-" + pad2(d), rest: line.replace(m[0], " ") };
    }
    m = line.match(DATE_MD);
    if (m) {
      const mo = +m[1], d = +m[2];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31)
        return { date: new Date().getFullYear() + "-" + pad2(mo) + "-" + pad2(d), rest: line.replace(m[0], " ") };
    }
    return { date: null, rest: line };
  }

  function extractAmount(line) {
    let m = line.match(AMOUNT_UNIT) || line.match(AMOUNT_SIGN);
    if (m) return { amount: parseFloat(m[1]), rest: line.replace(m[0], " ") };
    NUMBER.lastIndex = 0;
    let last = null, mm;
    while ((mm = NUMBER.exec(line)) !== null) last = mm;
    if (last) return { amount: parseFloat(last[1]), rest: line.slice(0, last.index) + " " + line.slice(last.index + last[0].length) };
    return { amount: null, rest: line };
  }

  function detectType(line) {
    if (/^\s*[+＋]/.test(line) || /[+＋]\s*\d/.test(line)) return "income";
    for (const kw of INCOME_KEYWORDS) if (line.indexOf(kw) >= 0) return "income";
    return "expense";
  }
  function detectCategory(line, type) {
    const pool = type === "income" ? INCOME : EXPENSE;
    let best = null, bestLen = 0;
    pool.forEach((c) => {
      c.keywords.forEach((kw) => {
        if (line.indexOf(kw) >= 0 && kw.length > bestLen) { best = c.name; bestLen = kw.length; }
      });
    });
    if (best) return best;
    return type === "income" ? "其他收入" : "其他";
  }
  function cleanNote(text, category) {
    let note = text.replace(/[¥￥]/g, " ").replace(/\s+/g, " ").trim().replace(/^[,，;；\-—|:：]+|[,，;；\-—|:：]+$/g, "");
    if (note === category) return "";
    return note;
  }

  function parseLine(line, defaultDate) {
    const raw = line.trim();
    if (!raw) return null;
    const d = extractDate(raw);
    const a = extractAmount(d.rest);
    const type = detectType(raw);
    const category = detectCategory(raw, type);
    let date = d.date;
    if (!date && a.amount != null && a.amount > 0) date = defaultDate || todayStr();
    return {
      date,
      type,
      category,
      amount: a.amount != null ? Math.round(a.amount * 100) / 100 : 0,
      note: cleanNote(a.rest, category),
      raw,
      valid: !!(date && a.amount != null && a.amount > 0),
    };
  }
  function parseText(text, defaultDate) {
    const out = [];
    String(text || "").split(/\r?\n/).forEach((line) => {
      if (!line.trim()) return;
      const it = parseLine(line, defaultDate || todayStr());
      if (it) out.push(it);
    });
    return out;
  }

  global.Store = {
    getCategories, iconOf, colorOf,
    register, login, logout, currentUser,
    addTransaction, addBatch, updateTransaction, deleteTransaction, listTransactions, months,
    getMonthStats, parseText, todayStr,
  };
})(window);