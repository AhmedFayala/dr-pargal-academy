/* Direction C — The Console. Screens: sign-in, overview, students, student detail. */
(function () {
  "use strict";
  var D1 = window.D1;
  var L = D1.L;

  window.DIRECTION = {
    code: "C",
    ar: "المنصة",
    en: "The Console",
    characterAr: "يمنح الأكاديمية دقة غرفة عمليات: شريط داكن، شبكة شعرية، أرقام أحادية المسافة، وحالات تُقرأ بنظرة.",
    characterEn: "Gives the academy the precision of an operations room: an ink rail, hairline grid, monospaced figures and states readable at a glance.",
    tradeoffAr: "يقايض دفء العلامة بصرامة الأداة: كثافة وحقول تقنية قد تبدو إدارية أكثر منها إنسانية.",
    tradeoffEn: "Trades brand warmth for instrument severity: density and technical fields can read more administrative than human.",
    render: render,
  };

  function render(state) {
    var lang = state.lang;
    if (state.screen === "signin") return signin(lang);
    var content = {
      overview: overview(lang),
      students: students(lang),
      student: studentDetail(lang),
    }[state.screen] || overview(lang);
    return shell(lang, state.screen, content);
  }

  /* ---------- chrome ---------- */
  function shell(lang, active, content) {
    var items = D1.sections.map(function (s) {
      var cur = s.id === active || (active === "student" && s.id === "students");
      var count = s.id === "students" ? "412" : s.id === "payments" ? "84" : "";
      return '<a href="#"' + (cur ? ' aria-current="page"' : "") + ">" + D1.icon(s.icon, 15) + L(s, lang) +
        (count ? '<span class="cnt">' + D1.num(+count, lang) + "</span>" : "") + "</a>";
    }).join("");
    var crumb = { overview: "OVERVIEW", students: "STUDENTS", student: "STUDENTS / DETAIL" }[active] || "OVERVIEW";
    return '<div class="c-app"><aside class="c-rail"><div class="c-brand"><span class="m">' +
      D1.arch({ stroke: "currentColor", line: "var(--bronze)", width: 3.4 }) + '</span><span class="t"><b>' +
      (lang === "ar" ? D1.brand.ar : "Dr. Pargal") + '</b><span>DPA / ADMIN</span></span></div>' +
      '<div class="sect"><div class="cap">' + (lang === "ar" ? "أقسام السجل" : "RECORD SECTIONS") + '</div><nav class="c-nav">' + items + "</nav></div>" +
      '<div class="c-note"><div class="row"><span class="led"></span>API ONLINE · ' + (lang === "ar" ? "مستقر" : "STABLE") + "</div>" +
      '<div class="row"><span class="led"></span>LEDGER SEALED</div>' +
      '<div class="owners">' + D1.owners[0][lang] + " · " + D1.owners[1][lang] + "<span>OWNERS / FULL ACCESS</span></div></div></aside>" +
      '<main class="c-main"><header class="c-top"><div class="c-crumb"><span>DPA</span><span>/</span><span>ADMIN</span><span>/</span><b>' +
      crumb + '</b></div><div class="spacer"></div>' +
      '<div class="c-sync"><span class="led"></span>SYNC 09:40:12</div>' +
      '<label class="c-search">' + D1.icon("search", 13) + '<input type="search" placeholder="' +
      (lang === "ar" ? "بحث: طالب، دفعة، كورس…" : "Search: student, payment, course…") + '" /><kbd>/</kbd></label>' +
      '<button class="c-icbtn" type="button" aria-label="' + (lang === "ar" ? "تنبيهات" : "Alerts") + '">' + D1.icon("bell", 14) +
      '<span class="dot"></span></button>' +
      '<div class="c-session">' + D1.icon("lock", 10) + "IDLE <b>29:41</b></div>" +
      '<div class="c-owner"><span class="av">' + D1.owners[0].initial + '</span><span class="who"><b>' + D1.owners[0][lang] +
      "</b><span>OWNER</span></span></div></header>" +
      '<div class="c-page">' + content + "</div></main></div>";
  }

  function head(lang, kicker, title, sub, actions) {
    return '<div class="c-head"><div><div class="c-kicker">' + kicker + '</div><h1>' + title +
      '</h1><div class="sub">' + sub + '</div></div><div class="spacer"></div><div class="c-actions">' + actions + "</div></div>";
  }

  function status(s, lang) {
    var st = D1.status[s];
    return '<span class="c-status" data-tone="' + st.tone + '"><span class="led"></span>' + L(st, lang) + "</span>";
  }

  function spark(values) {
    var w = 44, h = 16, max = Math.max.apply(null, values), min = Math.min.apply(null, values);
    var bw = 4, gap = 1.6;
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '">' +
      values.map(function (v, i) {
        var bh = 3 + ((v - min) / (max - min || 1)) * (h - 3);
        return '<rect x="' + (i * (bw + gap)) + '" y="' + (h - bh) + '" width="' + bw + '" height="' + bh + '" fill="currentColor" opacity="' + (i === values.length - 1 ? 1 : 0.42) + '"/>';
      }).join("") + "</svg>";
  }

  var SPARK = {
    active: [244, 268, 291, 305, 322, 344, 366, 382],
    revenue: [41, 46, 52, 49, 61, 66, 74, 84],
    renew: [22, 31, 26, 34, 29, 24, 30, 27],
    hours: [98, 104, 110, 118, 112, 121, 124, 128],
  };

  function kpis(lang) {
    var icons = { active: "users", revenue: "wallet", renew: "refresh", hours: "clock" };
    return '<div class="c-kpis">' + D1.kpis.map(function (k) {
      var delta = (k.delta > 0 ? "+" : "−") + D1.num(Math.abs(k.delta), lang, { decimals: 1 }) + (lang === "ar" ? "٪" : "%");
      return '<div class="c-kpi"><div class="lbl">' + D1.icon(icons[k.key], 12) + L(k, lang) + "</div>" +
        '<div class="v">' + D1.num(k.value, lang) + (k.money ? "<small>" + (lang === "ar" ? "ج.م" : "EGP") + "</small>" : "") + "</div>" +
        '<div class="meta"><span class="' + (k.dir === "down-warn" ? "down" : "up") + '">' + delta + "</span><span>" +
        (lang === "ar" ? "مقابل الشهر السابق" : "vs last month") + '</span></div><div class="spark">' + spark(SPARK[k.key]) + "</div></div>";
    }).join("") + "</div>";
  }

  /* ---------- overview chart (bars) ---------- */
  function barChart(lang) {
    var w = 760, h = 236, rtl = lang === "ar";
    var top = 16, bottom = 30;
    var plotL = rtl ? 14 : 40;
    var plotR = rtl ? w - 40 : w - 14;
    var max = 90000, n = D1.months.length;
    var band = (plotR - plotL) / n;
    var bw = Math.min(34, band * 0.52);
    function xc(i) { return rtl ? plotR - band * (i + 0.5) : plotL + band * (i + 0.5); }
    function y(v) { return top + (1 - v / max) * (h - top - bottom); }
    var grid = [0, 30000, 60000, 90000].map(function (v) {
      return '<line x1="' + plotL + '" x2="' + plotR + '" y1="' + y(v) + '" y2="' + y(v) +
        '" stroke="var(--line)" stroke-width="1"' + (v === 0 ? ' stroke-opacity="0.9"' : ' stroke-dasharray="1 4"') + "/>" +
        '<text x="' + (rtl ? w - 6 : 6) + '" y="' + (y(v) + 3) + '" text-anchor="' + (rtl ? "end" : "start") +
        '" font-family="IBM Plex Mono, monospace" font-size="7.5" fill="var(--ink-3)">' + D1.num(v / 1000, lang) + "</text>";
    }).join("");
    var bars = D1.months.map(function (m, i) {
      var bh = y(0) - y(m.revenue);
      return '<rect x="' + (xc(i) - bw / 2) + '" y="' + y(m.revenue) + '" width="' + bw + '" height="' + bh +
        '" fill="' + (i === n - 1 ? "var(--bronze)" : "var(--teal)") + '" opacity="' + (i === n - 1 ? 1 : 0.46) + '"/>' +
        (i === n - 1 ? '<text x="' + xc(i) + '" y="' + (y(m.revenue) - 5) + '" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8" fill="var(--bronze)">' + D1.num(m.revenue, lang) + "</text>" : "");
    }).join("");
    var labels = D1.months.map(function (m, i) {
      return '<text x="' + xc(i) + '" y="' + (h - 9) + '" text-anchor="middle" font-family="IBMPlexSansArabic, Inter, sans-serif" font-size="8.5" fill="var(--ink-3)">' + L(m, lang) + "</text>";
    }).join("");
    return '<svg viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' +
      (lang === "ar" ? "أعمدة الإيراد الشهري" : "Monthly revenue bars") + '">' + grid + bars + labels + "</svg>";
  }

  /* ---------- overview ---------- */
  function overview(lang) {
    var renew = D1.expiring.map(function (e) {
      return '<div class="row"><div class="who"><b>' + L(e, lang) + "</b><span>" + L({ ar: e.planAr, en: e.planEn }, lang) +
        "</span></div><span class=\"days\">" + (lang === "ar" ? D1.num(e.days, lang) + "d" : e.days + "d") + '</span><span class="amt">' +
        D1.num(e.amount, lang) + "</span></div>";
    }).join("");
    var pays = D1.payments.slice(0, 5).map(function (p, i) {
      return '<tr><td class="mono">PAY-' + (1058 - i) + '</td><td class="name">' + L(p, lang) + '</td><td class="mono">' +
        L({ ar: p.kindAr, en: p.kindEn }, lang) + '</td><td>' + L({ ar: p.methodAr, en: p.methodEn }, lang) +
        '</td><td class="amt">' + D1.money(p.amount, lang) + "</td><td>" + status(p.status, lang) + "</td></tr>";
    }).join("");
    return head(lang, "OPERATIONS / 01", (lang === "ar" ? "نظرة عامة" : "Overview"),
      (lang === "ar" ? "الجمعة ١١ ديسمبر ٢٠٢٦ · البيانات حتى ٠٩:٤٠:١٢" : "Fri 11 Dec 2026 · data to 09:40:12"),
      '<button class="c-btn c-btn-ghost" type="button">' + D1.icon("download", 13) + (lang === "ar" ? "تصدير" : "Export") + "</button>" +
      '<button class="c-btn" type="button">' + D1.icon("plus", 13) + (lang === "ar" ? "طالب جديد" : "New student") + "</button>") +
      kpis(lang) +
      '<div class="c-grid"><section class="c-panel"><div class="c-ph"><h3>' + (lang === "ar" ? "الإيراد الشهري" : "Monthly revenue") +
      '</h3><span class="note">LAST 8 MO · EGP</span><span class="spacer"></span><a href="#">REPORTS →</a></div>' +
      '<div class="c-chart">' + barChart(lang) + "</div></section>" +
      '<aside class="c-panel"><div class="c-ph"><h3>' + (lang === "ar" ? "تجديدات قريبة" : "Renewals due") +
      '</h3><span class="note">27 / 14D</span><span class="spacer"></span><a href="#">VIEW →</a></div><div class="c-list">' +
      renew + "</div></aside></div>" +
      '<section class="c-panel" style="margin-block-start:12px;flex:1;min-height:0"><div class="c-ph"><h3>' +
      (lang === "ar" ? "آخر المدفوعات" : "Recent payments") + '</h3><span class="note">' + (lang === "ar" ? "أحدث ٥ قيود" : "LATEST 5 ENTRIES") +
      '</span><span class="spacer"></span><a href="#">ALL →</a></div>' +
      '<table class="c-table"><thead><tr><th>REF</th><th>' + (lang === "ar" ? "الطالب" : "STUDENT") + "</th><th>" +
      (lang === "ar" ? "البيان" : "DESCRIPTION") + "</th><th>" + (lang === "ar" ? "الطريقة" : "METHOD") + "</th><th class=\"ta-end\">" +
      (lang === "ar" ? "المبلغ" : "AMOUNT") + "</th><th>" + (lang === "ar" ? "الحالة" : "STATUS") + "</th></tr></thead><tbody>" +
      pays + "</tbody></table></section>";
  }

  /* ---------- students ---------- */
  function students(lang) {
    var rows = D1.students.map(function (s) {
      var plan = D1.plan(s.plan);
      return '<tr><td><span style="display:inline-block;width:11px;height:11px;border:1px solid var(--line-2);background:var(--raised)"></span></td>' +
        '<td><div class="c-person"><span class="av">' + D1.initials(L(s, lang)) + '</span><span><b>' + L(s, lang) + "</b><span>" +
        s.id + "</span></span></div></td><td>" + L(plan, lang) + "</td><td>" + status(s.status, lang) + "</td>" +
        '<td><div class="c-prog"><span class="track"' + (s.progress < 35 ? ' data-tone="bronze"' : "") +
        '><i style="inline-size:' + s.progress + '%"></i></span><span>' + D1.pct(s.progress, lang) + "</span></div></td><td class=\"mono\">" +
        D1.date(s.last, lang) + '</td><td class="amt">' + D1.money(s.paid, lang) + '</td><td class="amt" style="' +
        (s.balance ? "color:var(--bad)" : "color:var(--ink-3)") + '">' + (s.balance ? D1.money(s.balance, lang) : "—") +
        '</td><td><button class="c-icbtn" style="width:22px;height:22px;border:0;background:transparent" type="button">' + D1.icon("more", 14) + "</button></td></tr>";
    }).join("");
    var opts = function (label, list) {
      return '<div class="grp"><div class="g">' + label + "</div>" + list.map(function (o) {
        return '<div class="opt" data-on="' + (o[2] ? "true" : "false") + '"><span class="box"></span>' + o[0] + '<span class="n">' + o[1] + "</span></div>";
      }).join("") + "</div>";
    };
    return head(lang, "REGISTER / STUDENTS", (lang === "ar" ? "الطلاب" : "Students"),
      (lang === "ar" ? "٣٨٢ نشطًا · ٤١٢ مسجلًا · ١٠ معروضين" : "382 active · 412 registered · 10 shown"),
      '<button class="c-btn c-btn-ghost" type="button">' + D1.icon("download", 13) + "CSV</button>" +
      '<button class="c-btn" type="button">' + D1.icon("plus", 13) + (lang === "ar" ? "إضافة طالب" : "Add student") + "</button>") +
      '<div class="c-toolbar"><button class="c-tabbtn" aria-pressed="true" type="button">' + (lang === "ar" ? "الكل" : "All") +
      ' <span class="n">412</span></button><button class="c-tabbtn" aria-pressed="false" type="button">' + (lang === "ar" ? "نشط" : "Active") +
      ' <span class="n">355</span></button><button class="c-tabbtn" aria-pressed="false" type="button">' + (lang === "ar" ? "قرب الانتهاء" : "Expiring") +
      ' <span class="n">27</span></button><button class="c-tabbtn" aria-pressed="false" type="button">' + (lang === "ar" ? "موقوف" : "Paused") +
      ' <span class="n">18</span></button><div class="spacer"></div><span class="c-sync">SORT: LAST_ACTIVE ↓</span>' +
      '<button class="c-tabbtn" type="button">' + D1.icon("filter", 13) + (lang === "ar" ? "أعمدة" : "Columns") + "</button></div>" +
      '<div class="c-body"><aside class="c-filters"><div class="cap">' + (lang === "ar" ? "فلترة النتائج" : "FILTER RESULTS") + "</div>" +
      opts(lang === "ar" ? "الحالة" : "STATUS", [[lang === "ar" ? "نشط" : "Active", "355", true], [lang === "ar" ? "قرب الانتهاء" : "Expiring", "27", false], [lang === "ar" ? "موقوف" : "Paused", "18", false], [lang === "ar" ? "منتهي" : "Expired", "12", false]]) +
      opts(lang === "ar" ? "الخطة" : "PLAN", [[lang === "ar" ? "شهري" : "Monthly", "189", true], [lang === "ar" ? "ربع سنوي" : "Quarterly", "132", true], [lang === "ar" ? "خطة الترم" : "Term plan", "91", true]]) +
      '<div class="grp"><div class="g">' + (lang === "ar" ? "تاريخ الانضمام" : "JOINED") + '</div><div class="opt" data-on="false"><span class="box"></span>' +
      (lang === "ar" ? "آخر ٣٠ يومًا" : "Last 30 days") + '</div><div class="opt" data-on="false"><span class="box"></span>' +
      (lang === "ar" ? "هذا الترم" : "This term") + "</div></div>" +
      '<button class="apply" type="button">' + (lang === "ar" ? "تطبيق" : "Apply") + '</button><button class="reset" type="button">' +
      (lang === "ar" ? "مسح الفلاتر" : "clear filters") + "</button></aside>" +
      '<div class="c-tablewrap"><table class="c-table"><thead><tr><th></th><th>' + (lang === "ar" ? "الطالب" : "STUDENT") + "</th><th>" +
      (lang === "ar" ? "الخطة" : "PLAN") + "</th><th>" + (lang === "ar" ? "الحالة" : "STATUS") + "</th><th>" +
      (lang === "ar" ? "التقدم" : "PROGRESS") + "</th><th>" + (lang === "ar" ? "آخر نشاط" : "LAST ACTIVE") + "</th><th class=\"ta-end\">" +
      (lang === "ar" ? "المدفوع" : "PAID") + "</th><th class=\"ta-end\">" + (lang === "ar" ? "الرصيد" : "BALANCE") + "</th><th></th></tr></thead><tbody>" +
      rows + "</tbody></table><div class=\"c-foot\"><span>" + (lang === "ar" ? "١٠ من ٤١٢ صفًا" : "10 of 412 rows") +
      '</span><span>PAGE_SIZE 50</span><div class="spacer"></div><button type="button">‹</button><button type="button" aria-current="true">1</button>' +
      '<button type="button">2</button><button type="button">3</button><button type="button">…</button><button type="button">9</button><button type="button">›</button></div></div></div>';
  }

  /* ---------- student detail ---------- */
  function studentDetail(lang) {
    var s = D1.student;
    var plan = D1.plan(s.plan);
    var courses = s.courses.map(function (c) {
      var pct = Math.round((c.done / c.total) * 100);
      return '<div class="c-course"><div><b>' + L(c, lang) + "</b><small>" + L({ ar: c.lastAr, en: c.lastEn }, lang) +
        '</small></div><div class="c-prog"><span class="track"><i style="inline-size:' + pct + '%"></i></span><span>' +
        D1.num(c.done, lang) + "/" + D1.num(c.total, lang) + '</span></div><span class="pct">' + D1.pct(pct, lang) + "</span></div>";
    }).join("");
    var pays = s.payments.map(function (p, i) {
      return '<tr><td class="mono">PAY-' + (1058 + (2 - i)) + "</td><td>" + L({ ar: p.dateAr, en: p.dateEn }, lang) +
        '</td><td class="name">' + L({ ar: p.kindAr, en: p.kindEn }, lang) + "</td><td>" + L({ ar: p.methodAr, en: p.methodEn }, lang) +
        '</td><td class="amt">' + D1.money(p.amount, lang) + "</td><td>" + status(p.status, lang) + "</td></tr>";
    }).join("");
    var ledger = [
      { t: "2026-12-10 20:52", ar: "منح وصول — خطة الترم", en: "Access granted — term plan", by: "AHMED", days: "+180d" },
      { t: "2026-09-02 18:10", ar: "منح وصول — تجديد", en: "Access granted — renewal", by: "MOHAMED", days: "+90d" },
      { t: "2026-06-01 12:04", ar: "بداية الخطة — خطة الترم", en: "Plan start — term plan", by: "AHMED", days: "+180d" },
      { t: "2026-05-28 09:22", ar: "إنشاء الحساب", en: "Account created", by: "SYSTEM", days: "—" },
    ].map(function (e) {
      return '<div class="ev"><span class="t">' + e.t + '</span><div class="d"><b>' + (lang === "ar" ? e.ar : e.en) + "</b><span>" +
        e.by + " · " + e.days + "</span></div><span class=\"tag\">" + (lang === "ar" ? "قيد" : "ENTRY") + "</span></div>";
    }).join("");
    return '<div class="c-idbar"><span class="av">' + D1.initials(L(s, lang)) + '</span><div class="who"><h1>' + L(s, lang) +
      '</h1><div class="m"><span>' + s.id + "</span><span>·</span><span>" + s.phone + "</span><span>·</span><span>" +
      (lang === "ar" ? "انضم " : "joined ") + L({ ar: s.joinedAr, en: s.joinedEn }, lang) + "</span></div></div>" +
      '<div class="c-kv"><div class="kv"><span>PLAN</span><b>' + L(plan, lang) + '</b></div><div class="kv"><span>STATUS</span><b>' +
      L(D1.status[s.status], lang) + '</b></div><div class="kv"><span>RENEWS</span><b>' +
      L({ ar: s.nextRenewalAr, en: s.nextRenewalEn }, lang) + '</b></div><div class="kv"><span>PAID</span><b>' +
      D1.money(s.totalPaid, lang) + '</b></div></div><div class="spacer"></div><div class="c-actions">' +
      '<button class="c-btn c-btn-ghost" type="button">' + D1.icon("mail", 13) + (lang === "ar" ? "رسالة" : "Message") + "</button>" +
      '<button class="c-btn" type="button">' + D1.icon("refresh", 13) + (lang === "ar" ? "تجديد" : "Renew") + "</button></div></div>" +
      '<div class="c-tabs"><button aria-selected="true" role="tab">' + (lang === "ar" ? "نظرة عامة" : "Overview") + "</button>" +
      '<button aria-selected="false" role="tab">' + (lang === "ar" ? "المدفوعات" : "Payments") + "</button>" +
      '<button aria-selected="false" role="tab">' + (lang === "ar" ? "التقدم" : "Progress") + "</button>" +
      '<button aria-selected="false" role="tab">' + (lang === "ar" ? "السجل" : "Audit log") + "</button><div class=\"spacer\"></div>" +
      '<span class="upd">UPDATED 09:40:12 · UTC+2</span></div>' +
      '<div class="c-detail"><div class="c-col"><section class="c-panel"><div class="c-ph"><h3>' +
      (lang === "ar" ? "الاشتراك الحالي" : "Current subscription") + '</h3><span class="note">TXN 0142 / LIVE</span><span class="spacer"></span>' +
      status(s.status, lang) + '</div><div class="c-summary">' +
      '<div class="cell"><span>PLAN</span><b>' + L(plan, lang) + "</b></div><div class=\"cell\"><span>RENEWS</span><b>" +
      L({ ar: s.nextRenewalAr, en: s.nextRenewalEn }, lang) + "</b></div><div class=\"cell\"><span>REMAINING</span><b>" +
      L({ ar: s.remainingAr, en: s.remainingEn }, lang) + "</b></div><div class=\"cell\"><span>PAID</span><b>" +
      D1.money(s.totalPaid, lang) + "</b></div></div></section>" +
      '<section class="c-panel"><div class="c-ph"><h3>' + (lang === "ar" ? "تقدم الكورسات" : "Course progress") +
      '</h3><span class="note">4 COURSES / 62 LECTURES</span></div>' + courses + "</section>" +
      '<section class="c-panel" style="flex:1;min-height:0"><div class="c-ph"><h3>' + (lang === "ar" ? "سجل المدفوعات" : "Payment history") +
      '</h3><span class="spacer"></span><a href="#">FULL →</a></div><table class="c-table"><thead><tr><th>REF</th><th>' +
      (lang === "ar" ? "التاريخ" : "DATE") + "</th><th>" + (lang === "ar" ? "البيان" : "DESCRIPTION") + "</th><th>" +
      (lang === "ar" ? "الطريقة" : "METHOD") + '</th><th class="ta-end">' + (lang === "ar" ? "المبلغ" : "AMOUNT") + "</th><th>" +
      (lang === "ar" ? "الحالة" : "STATUS") + "</th></tr></thead><tbody>" + pays + "</tbody></table></section></div>" +
      '<aside class="c-col"><section class="c-panel"><div class="c-ph"><h3>' + (lang === "ar" ? "سجل الاستحقاق" : "Entitlement ledger") +
      '</h3><span class="note">APPEND-ONLY</span></div><div class="c-ledger">' + ledger + "</div></section>" +
      '<section class="c-panel"><div class="c-ph"><h3>' + (lang === "ar" ? "بيانات الاتصال" : "Contact") + '</h3></div>' +
      '<div class="c-contact">' + D1.icon("phone", 13) + '<bdi class="mono">' + s.phone + "</bdi></div>" +
      '<div class="c-contact">' + D1.icon("mail", 13) + '<bdi class="mono">' + s.email + "</bdi></div>" +
      '<div class="c-contact">' + D1.icon("shield", 13) + (lang === "ar" ? "موثّق بالجوال" : "Phone verified") + "</div>" +
      '<div class="c-contact">' + D1.icon("clock", 13) + (lang === "ar" ? "آخر نشاط " : "Last active ") + L({ ar: s.lastAr, en: s.lastEn }, lang) + "</div></section>" +
      '<section class="c-panel"><div class="c-ph"><h3>' + (lang === "ar" ? "ملاحظة المالكين" : "Owners' note") + "</h3></div>" +
      '<div class="c-note-box">' + (lang === "ar" ? "طلبت تمديدًا بعد الامتحانات، وأُكّد هاتفيًا في ١٠ ديسمبر ٢٠٢٦." : "Asked for an extension after the exams; confirmed by phone on 10 Dec 2026.") + "</div></section></aside></div>";
  }

  /* ---------- sign in ---------- */
  function signin(lang) {
    var t = lang === "ar" ? {
      crumb: "دخول المالكين", step: "الخطوة ٢ من ٢", h1: "تأكيد الدخول", sub: "أدخل الرمز المرسل إلى جوالك لإتمام الدخول إلى وحدة التحكم.",
      s1: "الحساب", s2: "الجوال", email: "البريد", pass: "كلمة المرور", edit: "تعديل",
      lab: "رمز التأكيد", sent: "أُرسل إلى ‎+20 100 ••• 7742‎", resend: "إعادة الإرسال", timer: "00:42",
      submit: "فتح وحدة التحكم", idle: "الجلسة تُقفل تلقائيًا بعد ٣٠ دقيقة من عدم النشاط. بعد القفل يلزم تأكيد الجوال من جديد.",
      terms: "الاستخدام", privacy: "الخصوصية", cr: "© ٢٠٢٦ أكاديمية الدكتور برجل",
      bootLine: "ACCESS / OWNERS", headline: "وحدة تحكم الأكاديمية.",
      bootLead: "الطلاب، المدفوعات، الاستحقاقات والتقارير — في سجل واحد محكم.",
      api: "API", apiV: "ONLINE", ledger: "LEDGER", ledgerV: "SEALED", idleKey: "IDLE_TIMEOUT", idleV: "30m",
      owners: "OWNERS: AHMED · MOHAMED", build: "BUILD 1.0.0 · EG · UTC+2",
    } : {
      crumb: "OWNER SIGN-IN", step: "STEP 02 / 02", h1: "Confirm sign-in", sub: "Enter the code sent to your phone to finish signing in to the console.",
      s1: "Account", s2: "Mobile", email: "Email", pass: "Password", edit: "Edit",
      lab: "Confirmation code", sent: "Sent to +20 100 ••• 7742", resend: "Resend", timer: "00:42",
      submit: "Open console", idle: "The session locks automatically after 30 minutes of inactivity; unlocking requires mobile confirmation again.",
      terms: "Terms", privacy: "Privacy", cr: "© 2026 Dr. Pargal Academy",
      bootLine: "ACCESS / OWNERS", headline: "The academy control room.",
      bootLead: "Students, payments, entitlements and reports — one sealed record.",
      api: "API", apiV: "ONLINE", ledger: "LEDGER", ledgerV: "SEALED", idleKey: "IDLE_TIMEOUT", idleV: "30m",
      owners: "OWNERS: AHMED · MOHAMED", build: "BUILD 1.0.0 · EG · UTC+2",
    };
    var filled = ["٤", "٩", "٢", "٧"].map(function (d) { return '<i class="filled">' + d + "</i>"; }).join("");
    return '<div class="c-sign"><section class="c-boot"><div class="top"><span>' + t.build + '</span><span class="b"><span class="led"></span>SECURE</span></div>' +
      '<div class="mark"><span class="m">' + D1.arch({ stroke: "currentColor", line: "var(--bronze)", width: 3.2 }) + '</span><span class="t"><b>' +
      (lang === "ar" ? D1.brand.ar : "Dr. Pargal") + '</b><span>ACADEMY / CONTROL PLANE</span></span></div>' +
      '<div class="body"><div class="line">' + t.bootLine + "</div><h2>" + t.headline + "</h2><p>" + t.bootLead + "</p></div>" +
      '<div class="status"><div class="s"><span class="led"></span>' + t.api + "<b>" + t.apiV + "</b></div>" +
      '<div class="s"><span class="led"></span>' + t.ledger + "<b>" + t.ledgerV + "</b></div>" +
      '<div class="s"><span class="led" style="background:var(--bronze)"></span>' + t.idleKey + "<b>" + t.idleV + "</b></div>" +
      '<div class="owners">' + t.owners + "</div></div></section>" +
      '<section class="c-auth"><div class="top"><span>' + t.crumb + '</span><span class="ledline"><span class="led"></span>' + t.step + "</span></div>" +
      '<div class="form"><div class="steps"><span class="st" data-s="done"><b>01</b>' + t.s1 + '</span><span class="ln"></span>' +
      '<span class="st" data-s="active"><b>02</b>' + t.s2 + "</span></div>" +
      "<h1>" + t.h1 + "</h1><p class=\"sub\">" + t.sub + "</p>" +
      '<div class="acct"><div class="r">' + D1.icon("mail", 13) + '<span class="v">ahmed@example.com</span><a href="#">' + t.edit + "</a></div>" +
      '<div class="r">' + D1.icon("lock", 13) + '<span class="v">••••••••••</span><a href="#">' + t.edit + "</a></div></div>" +
      '<div class="lab"><span>' + t.lab + "</span><span>" + t.sent + "</span></div>" +
      '<div class="c-code">' + filled + "<i></i><i class=\"caret\"></i></div>" +
      '<div class="hint"><span>' + (lang === "ar" ? "لم يصلك الرمز؟" : "No code?") + ' <a href="#" style="color:var(--bronze)">' + t.resend + "</a></span><b>" + t.timer + "</b></div>" +
      '<button class="c-btn submit" type="button">' + D1.icon("arrow", 15) + t.submit + "</button>" +
      '<div class="idle">' + D1.icon("shield", 13) + "<span>" + t.idle + "</span></div>" +
      '<div class="authfoot"><span><a href="#">' + t.terms + '</a> · <a href="#">' + t.privacy + "</a></span><span>" + t.cr + "</span></div>" +
      "</div></section></div>";
  }
})();
