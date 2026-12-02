/* 度支 · 轻量 SVG 图表引擎（无外部依赖） */
(function () {
  "use strict";

  const JADE = "#34D399";
  const GOLD = "#E3C88F";

  function fmt(n) {
    return Number(n || 0).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function empty(container, text) {
    container.innerHTML =
      '<div class="empty-state"><div class="es-icon">◷</div><p>' + (text || "暂无数据") + "</p></div>";
  }
  function niceCeil(v) {
    if (v <= 0) return 10;
    const mag = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / mag;
    let nice;
    if (n <= 1) nice = 1;
    else if (n <= 2) nice = 2;
    else if (n <= 2.5) nice = 2.5;
    else if (n <= 5) nice = 5;
    else nice = 10;
    return nice * mag;
  }

  function donut(container, items, opts) {
    opts = opts || {};
    items = (items || []).filter((i) => i.value > 0);
    if (!items.length) { empty(container, opts.emptyText || "暂无数据"); return; }
    const size = 190, stroke = 20, r = (size - stroke) / 2, c = 2 * Math.PI * r, cx = size / 2, cy = size / 2;
    const total = items.reduce((s, x) => s + x.value, 0);
    let offset = 0, arcs = "";
    const gap = items.length > 1 ? 2 : 0;
    items.forEach((it) => {
      const len = (it.value / total) * c;
      const drawLen = Math.max(len - gap, 1);
      arcs +=
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + it.color +
        '" stroke-width="' + stroke + '" stroke-dasharray="' + drawLen + " " + (c - drawLen) +
        '" stroke-dashoffset="' + -offset + '" transform="rotate(-90 ' + cx + " " + cy + ')">' +
        "<title>" + it.name + ": ¥" + fmt(it.value) + "</title></circle>";
      offset += len;
    });
    const center =
      '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" fill="#9CA69F" font-size="11" font-family="Inter,sans-serif">' +
      (opts.centerLabel || "") +
      "</text>" +
      '<text x="' + cx + '" y="' + (cy + 21) + '" text-anchor="middle" fill="#F0F2ED" font-size="18" font-weight="800" font-family="Inter,sans-serif">' +
      (opts.centerValue || "¥" + fmt(total)) + "</text>";
    const ptotal = total || 1;
    const legend = items.map((it) =>
      '<div class="legend-row"><span class="legend-dot" style="background:' + it.color +
      '"></span><span class="legend-name">' + it.name + '</span><span class="legend-val">¥' + fmt(it.value) +
      '</span><span class="legend-pct">' + (it.percent != null ? it.percent : ((it.value / ptotal) * 100).toFixed(1)) + "%</span></div>"
    ).join("");
    container.innerHTML =
      '<div class="donut-wrap"><svg class="donut-svg" viewBox="0 0 ' + size + " " + size + '" width="' + size + '" height="' + size + '">' +
      arcs + center + "</svg>" + '<div class="donut-legend">' + legend + "</div></div>";
  }

  function trend(container, data, opts) {
    opts = opts || {};
    if (!data || !data.length || data.every((d) => !d.value)) { empty(container, opts.emptyText || "暂无数据"); return; }
    const W = 620, H = 240, padL = 46, padR = 14, padT = 16, padB = 28;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const maxV = Math.max.apply(null, data.map((d) => d.value));
    const niceMax = niceCeil(maxV);
    const n = data.length, stepX = plotW / n;
    const barW = Math.max(Math.min(stepX * 0.62, 26), 2);

    let grid = "", yLabels = "";
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH * i) / 4, v = niceMax * (1 - i / 4);
      grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="rgba(220,235,225,0.06)" stroke-width="1"/>';
      const lbl = v >= 1000 ? (v / 1000).toFixed(v % 1000 === 0 ? 0 : 1) + "k" : Math.round(v);
      yLabels += '<text x="' + (padL - 8) + '" y="' + (y + 3) + '" text-anchor="end" class="trend-axis">' + lbl + "</text>";
    }
    const gid = "dg" + Math.random().toString(36).slice(2, 8);
    let bars = "";
    data.forEach((d, i) => {
      const x = padL + stepX * i + (stepX - barW) / 2;
      const h = (d.value / niceMax) * plotH, y = padT + plotH - h;
      bars += '<rect x="' + x + '" y="' + y + '" width="' + barW + '" height="' + Math.max(h, 0) +
        '" rx="3" fill="url(#' + gid + ')"><title>' + d.label + " 日: ¥" + fmt(d.value) + "</title></rect>";
    });
    const k = Math.ceil(n / 12);
    let xlabels = "";
    data.forEach((d, i) => {
      if (i % k === 0 || i === n - 1) {
        const x = padL + stepX * i + stepX / 2;
        xlabels += '<text x="' + x + '" y="' + (H - 9) + '" text-anchor="middle" class="trend-axis">' + d.label + "</text>";
      }
    });
    container.innerHTML =
      '<svg class="trend-svg" viewBox="0 0 ' + W + " " + H + '">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + JADE + '"/><stop offset="100%" stop-color="' + GOLD + '"/>' +
      "</linearGradient></defs>" + grid + yLabels + bars + xlabels + "</svg>";
  }

  function ranking(container, items, opts) {
    opts = opts || {};
    items = (items || []).filter((i) => i.value > 0);
    if (!items.length) { empty(container, opts.emptyText || "暂无数据"); return; }
    const max = Math.max.apply(null, items.map((i) => i.value));
    let html = '<div class="rank-wrap">';
    items.forEach((it, idx) => {
      const w = Math.max((it.value / max) * 100, 4);
      html +=
        '<div class="rank-row"><div class="rank-top"><span class="rank-idx">' + (idx + 1) +
        '</span><span class="rank-name">' + it.name + '</span><span class="rank-amt">¥' + fmt(it.value) +
        '</span></div><div class="rank-track"><div class="rank-fill" data-w="' + w + '" style="width:0%;background:linear-gradient(90deg,' +
        it.color + "," + it.color + '99)"></div></div></div>';
    });
    html += "</div>";
    container.innerHTML = html;
    requestAnimationFrame(function () {
      container.querySelectorAll(".rank-fill").forEach(function (el) { el.style.width = el.dataset.w + "%"; });
    });
  }

  window.Charts = { donut, trend, ranking, empty };
})();