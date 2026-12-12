/* Direction A — The Ledger. Screens: sign-in, overview, students, student detail. */
(function () {
  "use strict";
  var D1 = window.D1;
  var L = D1.L;

  window.DIRECTION = {
    code: "A",
    ar: "السِجل",
    en: "The Ledger",
    characterAr: "يمنح الأكاديمية وقارَ مؤسسةٍ سجلاتها مضبوطة: ورق دافئ، خطوط شعرية، وخط نسخي للعناوين.",
    characterEn: "Gives the academy the gravity of an institution whose records are beyond reproach: warm paper, hairline rules, a naskh voice for headings.",
    tradeoffAr: "يقايض السرعة البصرية بالوقار: كثافة عالية وخطوط رقيقة تجعل المسح السريع أبطأ من لوحة تشغيلية.",
    tradeoffEn: "Trades visual speed for gravity: high density and hairline type make fast scanning slower than an operations console.",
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
  function lockup(lang) {
    if (lang === "ar") {
      return '<div class="a-lockup">' + D1.arch({ stroke: "currentColor", line: "var(--bronze)", width: 3.2 }) +
        '<span class="ar-wm">' + D1.brand.ar + "</span></div>";
    }
    return '<div class="a-lockup">' + D1.arch({ stroke: "currentColor", line: "var(--bronze)", width: 3.2 }) +
      '<span class="wm"><b>Dr. Pargal</b><span>Academy</span></span></div>';
  }

  function topbar(lang) {
    return '<header class="a-top">' + lockup(lang) +
      '<span class="a-admin-tag">' + (lang === "ar" ? "الإدارة" : "Administration") + "</span>" +
      '<div class="spacer"></div>' +
      '<div class="a-session">' + D1.icon("lock", 12) + "<span>" + (lang === "ar" ? "تُقفل الجلسة بعد" : "Session locks in") +
      "</span><b>29:41</b></div>" +
      '<div class="a-owner"><span class="av">' + D1.owners[0].initial + '</span><span class="who"><b>' +
      L(D1.owners[0], lang) + "</b><span>" + (lang === "ar" ? "مالك" : "Owner") + "</span></span></div></header>";
  }

  function sidebar(lang, active) {
    var items = D1.sections.map(function (s, i) {
      var cur = s.id === active || (active === "student" && s.id === "students");
      return '<a href="#"' + (cur ? ' aria-current="page"' : "") + ">" +
        '<span class="ix">' + String(i + 1).padStart(2, "0") + "</span>" + L(s, lang) + "</a>";
    }).join("");
    return '<aside class="a-side"><div class="cap">' + (lang === "ar" ? "المحتويات" : "Contents") + "</div>" +
      '<nav class="a-nav">' + items + "</nav>" +
      '<div class="rule"></div>' +
      '<div class="owners"><div class="lbl">' + (lang === "ar" ? "مالكا الأكاديمية" : "Academy owners") + "</div>" +
      D1.owners.map(function (o) {
        return '<div class="row"><span class="dotav">' + o.initial + "</span>" + L(o, lang) +
          '<span style="color:var(--ink-3);font-size:9.5px">· ' + (lang === "ar" ? "كامل الصلاحية" : "full access") + "</span></div>";
      }).join("") + "</div>" +
      '<div class="colophon"><b>' + (lang === "ar" ? "أكاديمية الدكتور برجل" : "Dr. Pargal Academy") + "</b>" +
      (lang === "ar" ? "سجل الإدارة · الإصدار ١٫٠" : "Administration record · v1.0") + "</div></aside>";
  }

  function shell(lang, active, content) {
    return '<div class="a-app">' + topbar(lang) + '<div class="a-body">' + sidebar(lang, active) +
      '<main class="a-main">' + content + "</main></div></div>";
  }

  /* ---------- pieces ---------- */
  function chip(status, lang) {
    var s = D1.status[status];
    return '<span class="a-chip" data-tone="' + s.tone + '">' + L(s, lang) + "</span>";
  }

  function money(n, lang) {
    return '<bdi class="num">' + D1.money(n, lang) + "</bdi>";
  }

  function chart(lang) {
    var w = 720, h = 206;
    var top = 18, bottom = 34, hgt = h - top - bottom;
    var rtl = lang === "ar";
    var plotL = rtl ? 44 : 46;
    var plotR = rtl ? w - 46 : w - 44;
    var max = 90000;
    var n = D1.months.length;
    var step = (plotR - plotL) / (n - 1);
    function x(i) { return rtl ? plotR - i * step : plotL + i * step; }
    function y(v) { return top + (1 - v / max) * hgt; }
    var ticks = [0, 30000, 60000, 90000];
    var grid = ticks.map(function (v) {
      return '<line x1="' + plotL + '" x2="' + plotR + '" y1="' + y(v) + '" y2="' + y(v) +
        '" stroke="var(--rule)" stroke-width="1"' + (v === 0 ? ' stroke-opacity="0"' : "") + "/>" +
        '<text x="' + (rtl ? w - 8 : 8) + '" y="' + (y(v) + 3) + '" text-anchor="' + (rtl ? "end" : "start") +
        '" font-family="IBM Plex Mono, monospace" font-size="9" fill="var(--ink-3)">' + D1.num(v / 1000, lang) + "</text>";
    }).join("");
    var pts = D1.months.map(function (m, i) { return x(i) + "," + y(m.revenue); }).join(" ");
    var dots = D1.months.map(function (m, i) {
      return '<circle cx="' + x(i) + '" cy="' + y(m.revenue) + '" r="' + (i === n - 1 ? 3.6 : 2) +
        '" fill="' + (i === n - 1 ? "var(--bronze)" : "var(--paper)") + '" stroke="var(--bronze)" stroke-width="1.2"/>';
    }).join("");
    var labels = D1.months.map(function (m, i) {
      return '<text x="' + x(i) + '" y="' + (h - 12) + '" text-anchor="middle" font-family="Inter, IBMPlexSansArabic, sans-serif" font-size="9" fill="var(--ink-3)">' + L(m, lang) + "</text>";
    }).join("");
    var last = D1.months[n - 1];
    var lx = x(n - 1);
    var ly = y(last.revenue);
    var lastLabel = '<text x="' + lx + '" y="' + (ly - 10) + '" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="var(--bronze)">' + D1.num(last.revenue, lang) + "</text>";
    return '<svg viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' +
      (lang === "ar" ? "الإيراد الشهري آخر ثمانية أشهر" : "Monthly revenue, last eight months") + '">' +
      grid + '<polyline points="' + pts + '" fill="none" stroke="var(--bronze)" stroke-width="1.6" stroke-linejoin="round"/>' +
      dots + lastLabel + labels + "</svg>";
  }

  function spark(values, lang) {
    var w = 86, h = 18, max = Math.max.apply(null, values), min = Math.min.apply(null, values);
    var pts = values.map(function (v, i) {
      var x = (i / (values.length - 1)) * w;
      var y = h - ((v - min) / (max - min || 1)) * (h - 3) - 1.5;
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '"><polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
  }

  var SPARKS = {
    active: [244, 268, 291, 305, 322, 344, 366, 382],
    revenue: [41000, 46500, 52000, 49800, 61000, 66500, 74000, 84500],
    renew: [22, 31, 26, 34, 29, 24, 30, 27],
    hours: [980, 1040, 1105, 1180, 1120, 1210, 1248, 1284],
  };

  function kpis(lang) {
    var foot = {
      ar: ["من ٤١٢ حسابًا مسجلًا", "مقابل ٧٨٬١٦٠ في نوفمبر", "٣ منها متأخرة", "بمتوسط ٣٫٤ ساعة للطالب"],
      en: ["of 412 registered accounts", "against 78,160 in November", "3 are overdue", "averaging 3.4 hours per student"],
    }[lang];
    return D1.kpis.map(function (k, i) {
      var value = k.money ? D1.num(k.value, lang) : D1.num(k.value, lang);
      var delta = (k.delta > 0 ? "+" : "−") + D1.num(Math.abs(k.delta), lang, { decimals: 1 }) + (lang === "ar" ? "٪" : "%");
      return '<div class="a-kpi"><div class="top"><span class="lbl">' + L(k, lang) + '</span><span class="d" data-dir="' +
        k.dir + '">' + delta + "</span></div>" +
        '<div class="val">' + value + (k.money ? '<small>' + (lang === "ar" ? "ج.م" : "EGP") + "</small>" : "") + "</div>" +
        '<div class="spark">' + spark(SPARKS[k.key], lang) + "</div>" +
        '<div style="font-size:9.5px;color:var(--ink-3);margin-block-start:2px">' + foot[i] + "</div></div>";
    }).join("");
  }

  function actions(lang) {
    return '<div class="a-actions"><label class="a-search">' + D1.icon("search", 15) +
      '<input type="search" placeholder="' + (lang === "ar" ? "ابحث في السجل…" : "Search the ledger…") + '" aria-label="' +
      (lang === "ar" ? "بحث" : "Search") + '"/></label>' +
      '<button class="a-btn-ghost" type="button">' + D1.icon("download", 14) + (lang === "ar" ? "تصدير" : "Export") + "</button>" +
      '<button class="a-btn" type="button">' + D1.icon("plus", 14) + (lang === "ar" ? "إضافة طالب" : "Add student") + "</button></div>";
  }

  /* ---------- overview ---------- */
  function overview(lang) {
    var expRows = D1.expiring.map(function (e) {
      return '<div class="row"><div class="who"><b>' + L(e, lang) + "</b><span>" + L({ ar: "خطة ", en: "Plan " }, lang) +
        L({ ar: e.planAr, en: e.planEn }, lang) + "</span></div>" +
        '<span class="days">' + (lang === "ar" ? D1.num(e.days, lang) + " أيام" : e.days + " days") + "</span>" +
        '<span class="amt">' + D1.money(e.amount, lang) + "</span></div>";
    }).join("");
    var payRows = D1.payments.slice(0, 4).map(function (p) {
      return "<tr><td class=\"name\">" + L(p, lang) + "</td><td>" + L({ ar: p.kindAr, en: p.kindEn }, lang) + "</td><td>" +
        L({ ar: p.methodAr, en: p.methodEn }, lang) + '</td><td><bdi class="num">' + D1.money(p.amount, lang) + "</bdi></td><td>" +
        chip(p.status, lang) + "</td></tr>";
    }).join("");
    return '<div class="a-page">' +
      '<div class="a-head"><div><div class="a-eyebrow">' + (lang === "ar" ? "لوحة الإدارة" : "Administration") + "</div>" +
      "<h1>" + (lang === "ar" ? "نظرة عامة" : "Overview") + "</h1>" +
      '<div class="sub">' + (lang === "ar" ? "الجمعة ١١ ديسمبر ٢٠٢٦ · آخر تحديث ٩:٤١ ص" : "Friday 11 December 2026 · updated 09:41") + "</div></div>" +
      '<div class="spacer"></div>' + actions(lang) + "</div>" +
      '<section class="a-kpis">' + kpis(lang) + "</section>" +
      '<div class="a-grid"><section class="a-panel"><div class="ph"><h3>' +
      (lang === "ar" ? "الإيراد الشهري" : "Monthly revenue") + '</h3><span class="note">' +
      (lang === "ar" ? "آخر ٨ أشهر · ج.م" : "last 8 months · EGP") + '</span><span class="spacer"></span><a href="#">' +
      (lang === "ar" ? "التقارير" : "Reports") + "</a></div><div class=\"a-chart\">" + chart(lang) + "</div></section>" +
      '<aside class="a-panel"><div class="ph"><h3>' + (lang === "ar" ? "تجديدات قريبة" : "Renewals due") + '</h3><span class="note">' +
      (lang === "ar" ? "٢٧ خلال ١٤ يومًا" : "27 in 14 days") + '</span><span class="spacer"></span><a href="#">' +
      (lang === "ar" ? "الاشتراكات" : "Plans") + "</a></div><div class=\"a-list\">" + expRows + "</div></aside></div>" +
      '<section class="a-panel" style="margin-block-start:18px"><div class="ph"><h3>' +
      (lang === "ar" ? "آخر المدفوعات" : "Recent payments") + '</h3><span class="spacer"></span><a href="#">' +
      (lang === "ar" ? "كل المدفوعات" : "All payments") + "</a></div>" +
      '<table class="a-table"><thead><tr><th>' + (lang === "ar" ? "الطالب" : "Student") + "</th><th>" +
      (lang === "ar" ? "البيان" : "Description") + "</th><th>" + (lang === "ar" ? "الطريقة" : "Method") + "</th><th>" +
      (lang === "ar" ? "المبلغ" : "Amount") + "</th><th>" + (lang === "ar" ? "الحالة" : "Status") + "</th></tr></thead><tbody>" +
      payRows + "</tbody></table></section></div>";
  }

  /* ---------- students ---------- */
  function students(lang) {
    var rows = D1.students.slice(0, 8).map(function (s) {
      var plan = D1.plan(s.plan);
      return '<tr><td><div class="a-person"><span class="av">' + D1.initials(L(s, lang)) + "</span><span><b>" +
        L(s, lang) + "</b><span>" + s.id + "</span></span></div></td><td>" + L(plan, lang) + "</td><td>" +
        chip(s.status, lang) + '</td><td><div class="a-prog-cell"><span class="a-prog"><i style="inline-size:' + s.progress +
        '%"></i></span><span>' + D1.num(s.progress, lang) + (lang === "ar" ? "٪" : "%") + "</span></div></td><td>" +
        D1.date(s.last, lang) + '</td><td><bdi class="num">' + D1.money(s.paid, lang) + "</bdi></td><td>" +
        (s.balance ? '<span style="color:var(--bad)"><bdi class="num">' + D1.money(s.balance, lang) + "</bdi></span>" : '<span style="color:var(--ink-3)">—</span>') + "</td></tr>";
    }).join("");
    return '<div class="a-page">' +
      '<div class="a-head"><div><div class="a-eyebrow">' + (lang === "ar" ? "السجل" : "The register") + "</div><h1>" +
      (lang === "ar" ? "الطلاب" : "Students") + "</h1><div class=\"sub\">" +
      (lang === "ar" ? "٣٨٢ نشطًا من ٤١٢ مسجلًا · آخر مزامنة ٩:٤٠ ص" : "382 active of 412 registered · synced 09:40") + "</div></div>" +
      '<div class="spacer"></div>' + actions(lang) + "</div>" +
      '<div class="a-filters"><div class="a-seg">' +
      [["all", lang === "ar" ? "الكل ٤١٢" : "All 412"], ["active", lang === "ar" ? "نشط ٣٥٥" : "Active 355"],
       ["expiring", lang === "ar" ? "قرب الانتهاء ٢٧" : "Expiring 27"], ["paused", lang === "ar" ? "موقوف ١٨" : "Paused 18"]]
        .map(function (b, i) { return '<button type="button" aria-pressed="' + (i === 0) + '">' + b[1] + "</button>"; }).join("") +
      '</div><span class="a-count">' + (lang === "ar" ? "عرض " : "Showing ") + "<b>١–٨</b>" + (lang === "ar" ? " من ٤١٢" : " of 412") +
      '</span><span class="spacer" style="flex:1"></span><span class="a-count">' +
      (lang === "ar" ? "مرتب: آخر نشاط" : "Sorted: last active") + "</span></div>" +
      '<section class="a-panel" style="flex:1;min-height:0"><table class="a-table wide"><thead><tr><th>' +
      (lang === "ar" ? "الطالب" : "Student") + "</th><th>" + (lang === "ar" ? "الخطة" : "Plan") + "</th><th>" +
      (lang === "ar" ? "الحالة" : "Status") + "</th><th>" + (lang === "ar" ? "التقدم" : "Progress") + "</th><th>" +
      (lang === "ar" ? "آخر نشاط" : "Last active") + "</th><th>" + (lang === "ar" ? "المدفوع" : "Paid") + "</th><th>" +
      (lang === "ar" ? "الرصيد" : "Balance") + "</th></tr></thead><tbody>" + rows + "</tbody></table>" +
      '<div class="a-foot"><span>' + (lang === "ar" ? "الأرصدة المدينة تظهر بالأحمر · كل المبالغ بالجنيه المصري" : "Outstanding balances in red · all amounts in EGP") +
      '</span><div class="a-pager"><button type="button">‹</button><button type="button" aria-current="true">١</button><button type="button">٢</button><button type="button">٣</button><button type="button">›</button></div></div></section>' +
      '<div class="a-strip">' +
      [["متوسط التقدم", "٤٨٪"], ["أرصدة مدينة", "٤٥٠ ج.م"], ["تسجيلات هذا الشهر", "٣١"], ["معدل التجديد", "٨٦٪"]]
        .map(function (x) { return '<div class="cell"><span>' + x[0] + "</span><b>" + x[1] + "</b></div>"; }).join("") +
      "</div></div>";
  }

  /* ---------- student detail ---------- */
  function studentDetail(lang) {
    var s = D1.student;
    var plan = D1.plan(s.plan);
    var courseRows = s.courses.map(function (c) {
      var pct = Math.round((c.done / c.total) * 100);
      return '<div class="a-course"><div><b>' + L(c, lang) + "</b><small>" + L({ ar: c.lastAr, en: c.lastEn }, lang) +
        '</small></div><span class="a-prog"><i style="inline-size:' + pct + '%"></i></span><span class="pct">' +
        D1.num(c.done, lang) + " / " + D1.num(c.total, lang) + " · " + D1.pct(pct, lang) + "</span></div>";
    }).join("");
    var payRows = s.payments.map(function (p) {
      return "<tr><td>" + L({ ar: p.dateAr, en: p.dateEn }, lang) + "</td><td class=\"name\">" +
        L({ ar: p.kindAr, en: p.kindEn }, lang) + "</td><td>" + L({ ar: p.methodAr, en: p.methodEn }, lang) +
        '</td><td><bdi class="num">' + D1.money(p.amount, lang) + "</bdi></td><td>" + chip(p.status, lang) + "</td></tr>";
    }).join("");
    var timeline = s.activity.map(function (a) {
      return '<div class="ev"><span class="dot"></span><div><p>' + L(a, lang) + "</p><span>" +
        L({ ar: a.whenAr, en: a.whenEn }, lang) + "</span></div></div>";
    }).join("");
    return '<div class="a-page">' +
      '<div class="a-crumbs"><a href="#">' + (lang === "ar" ? "الطلاب" : "Students") + "</a><span>" +
      (lang === "ar" ? "‹" : "›") + "</span><span>" + L(s, lang) + "</span></div>" +
      '<div class="a-identity"><span class="av">' + D1.initials(L(s, lang)) + "</span><div><h1>" + L(s, lang) +
      "</h1><div class=\"meta\"><span class=\"mono\">" + s.id + "</span><span>" + s.phone + "</span><span>" +
      (lang === "ar" ? "انضم في " : "Joined ") + L({ ar: s.joinedAr, en: s.joinedEn }, lang) + "</span><span>" +
      (lang === "ar" ? "آخر نشاط " : "Last active ") + L({ ar: s.lastAr, en: s.lastEn }, lang) + "</span></div></div>" +
      '<div class="spacer"></div><div class="a-actions"><button class="a-btn-ghost" type="button">' +
      D1.icon("mail", 14) + (lang === "ar" ? "رسالة" : "Message") + '</button><button class="a-btn-ghost" type="button">' +
      D1.icon("edit", 14) + (lang === "ar" ? "تعديل" : "Edit") + '</button><button class="a-btn" type="button">' +
      D1.icon("refresh", 14) + (lang === "ar" ? "تجديد الاشتراك" : "Renew plan") + "</button></div></div>" +
      '<div class="a-detail"><div class="a-detail-main">' +
      '<section class="a-panel"><div class="ph"><h3>' + (lang === "ar" ? "الاشتراك الحالي" : "Current subscription") +
      '</h3><span class="spacer"></span>' + chip(s.status, lang) + '</div><div class="a-summary">' +
      '<div class="cell"><div class="lbl">' + (lang === "ar" ? "الخطة" : "Plan") + '</div><div class="v">' + L(plan, lang) + "</div></div>" +
      '<div class="cell"><div class="lbl">' + (lang === "ar" ? "التجديد" : "Renews") + '</div><div class="v">' +
      L({ ar: s.nextRenewalAr, en: s.nextRenewalEn }, lang) + "</div></div>" +
      '<div class="cell"><div class="lbl">' + (lang === "ar" ? "المتبقي" : "Remaining") + '</div><div class="v">' +
      L({ ar: s.remainingAr, en: s.remainingEn }, lang) + "</div></div>" +
      '<div class="cell"><div class="lbl">' + (lang === "ar" ? "إجمالي المدفوع" : "Total paid") + '</div><div class="v">' +
      D1.money(s.totalPaid, lang) + "</div></div></div></section>" +
      '<section class="a-panel"><div class="ph"><h3>' + (lang === "ar" ? "تقدم الكورسات" : "Course progress") +
      '</h3><span class="note">' + (lang === "ar" ? "٤ كورسات · ٦٢ محاضرة" : "4 courses · 62 lectures") + "</span></div>" +
      '<div class="a-courses">' + courseRows + "</div></section>" +
      '<section class="a-panel"><div class="ph"><h3>' + (lang === "ar" ? "سجل المدفوعات" : "Payment history") +
      '</h3><span class="spacer"></span><a href="#">' + (lang === "ar" ? "كل السجل" : "Full history") + "</a></div>" +
      '<table class="a-table"><thead><tr><th>' + (lang === "ar" ? "التاريخ" : "Date") + "</th><th>" +
      (lang === "ar" ? "البيان" : "Description") + "</th><th>" + (lang === "ar" ? "الطريقة" : "Method") + "</th><th>" +
      (lang === "ar" ? "المبلغ" : "Amount") + "</th><th>" + (lang === "ar" ? "الحالة" : "Status") + "</th></tr></thead><tbody>" +
      payRows + "</tbody></table></section></div>" +
      '<aside class="a-side-panel"><section class="a-panel"><div class="ph"><h3>' +
      (lang === "ar" ? "بطاقة الطالب" : "Student card") + "</h3></div><div class=\"a-contact\">" +
      '<div class="line">' + D1.icon("phone", 14) + '<bdi class="mono">' + s.phone + "</bdi></div>" +
      '<div class="line">' + D1.icon("mail", 14) + '<bdi class="mono">' + s.email + "</bdi></div>" +
      '<div class="line">' + D1.icon("calendar", 14) + (lang === "ar" ? "انضم في " : "Joined ") + L({ ar: s.joinedAr, en: s.joinedEn }, lang) + "</div>" +
      '<div class="line">' + D1.icon("shield", 14) + (lang === "ar" ? "حساب موثّق بالجوال" : "Phone-verified account") + "</div></div></section>" +
      '<section class="a-panel" style="flex:1"><div class="ph"><h3>' + (lang === "ar" ? "آخر النشاط" : "Recent activity") +
      "</h3></div>" + '<div class="a-timeline">' + timeline + "</div></section>" +
      '<section class="a-panel"><div class="ph"><h3>' + (lang === "ar" ? "ملاحظة المالكين" : "Owners' note") +
      '</h3></div><div style="padding:12px 16px;font-size:10.5px;color:var(--ink-2);line-height:1.6">' +
      (lang === "ar" ? "طلبت تمديدًا بعد الامتحانات. تم التأكيد هاتفيًا في ١٠ ديسمبر." : "Asked for an extension after the exams. Confirmed by phone on 10 December.") +
      '</div></section></aside></div></div>';
  }

  /* ---------- sign in ---------- */
  function signin(lang) {
    var t = lang === "ar" ? {
      owners: "للمالكين فقط",
      quote: "سجل الأكاديمية، بين يديك.",
      lead: "الطلاب والمدفوعات والكورسات في دفتر واحد، محفوظ لمالكَي الأكاديمية.",
      legal: "أكاديمية الدكتور برجل",
      crumb: "دخول الإدارة",
      h1: "أهلًا بعودتك.",
      sub: "سجّل الدخول للمتابعة إلى سجل الأكاديمية.",
      s1: "الحساب", s2: "التأكيد بالجوال",
      email: "البريد الإلكتروني", pass: "كلمة المرور", edit: "تعديل",
      code: "رمز التأكيد", sent: "أُرسل إلى ‎+20 100 ••• 7742‎",
      resend: "إعادة الإرسال بعد", noCode: "لم يصلك الرمز؟",
      submit: "تأكيد الدخول",
      secure: "اتصال مشفّر · الرمز يُستخدم مرة واحدة ثم يُبطَل",
      idle: "لأمان السجل، تنتهي الجلسة تلقائيًا بعد ٣٠ دقيقة من عدم النشاط وتطلب الدخول من جديد.",
      terms: "سياسة الاستخدام", privacy: "الخصوصية",
      cr: "© ٢٠٢٦ أكاديمية الدكتور برجل",
    } : {
      owners: "OWNERS ONLY",
      quote: "The academy's record, in your hands.",
      lead: "Students, payments and courses in one ledger, kept for the two owners of the academy.",
      legal: "Dr. Pargal Academy",
      crumb: "ADMINISTRATION",
      h1: "Welcome back.",
      sub: "Sign in to continue to the academy's record.",
      s1: "Account", s2: "Mobile confirmation",
      email: "Email", pass: "Password", edit: "Edit",
      code: "Confirmation code", sent: "Sent to +20 100 ••• 7742",
      resend: "Resend in", noCode: "No code?",
      submit: "Confirm sign-in",
      secure: "Encrypted connection · the code is single-use and then revoked",
      idle: "For the record's safety, the session ends automatically after 30 minutes of inactivity and asks you to sign in again.",
      terms: "Terms of use", privacy: "Privacy",
      cr: "© 2026 Dr. Pargal Academy",
    };
    var dots = ["٤", "٩", "٢", "٧"].map(function (d) { return '<i class="filled">' + d + "</i>"; }).join("");
    return '<div class="a-sign">' +
      '<section class="a-sign-brand">' +
      '<div class="big-arch">' + D1.arch({ stroke: "currentColor", line: "currentColor", width: 1.2 }) + "</div>" +
      '<div class="mark-line">' + D1.arch({ stroke: "var(--pine)", line: "var(--bronze)", width: 3.4 }) +
      '<span class="t">' + (lang === "ar" ? D1.brand.ar : "Dr. Pargal") +
      '<span>' + (lang === "ar" ? "الإدارة" : "Academy administration") + "</span></span></div>" +
      '<div class="quote"><div class="folio">' + (lang === "ar" ? "سجل ٢٠٢٦ / الإدارة" : "LEDGER 2026 / ADMINISTRATION") + "</div>" +
      "<h2>" + t.quote + "</h2><p>" + t.lead + "</p>" +
      '<div class="legal"><span>' + (lang === "ar" ? "أكاديمية الدكتور برجل" : "Dr. Pargal Academy") + "</span><span>·</span><span>" +
      (lang === "ar" ? "حسابان فقط" : "two accounts only") + "</span></div></div></section>" +
      '<section class="a-sign-form"><div class="top"><span>' + t.owners + "</span><span>AR / EN · LIGHT / DARK</span></div>" +
      '<div class="a-steps"><span class="a-step" data-state="done"><b>١</b>' + t.s1 + '</span><span class="a-step-line"></span>' +
      '<span class="a-step" data-state="active"><b>٢</b>' + t.s2 + "</span></div>" +
      "<h1>" + t.h1 + "</h1><p class=\"sub\">" + t.sub + "</p>" +
      '<div class="a-account"><div class="arow">' + D1.icon("mail", 15) + '<span class="v mono">ahmed@example.com</span><a href="#">' + t.edit + "</a></div>" +
      '<div class="arow">' + D1.icon("lock", 15) + '<span class="v mono">••••••••••</span><a href="#">' + t.edit + "</a></div></div>" +
      '<div class="a-field"><label>' + t.code + "<span>" + t.sent + '</span></label><div class="a-code">' + dots +
      "<i></i><i class=\"caret\"></i></div>" +
      '<div class="a-hint"><span>' + t.noCode + ' <a href="#" style="color:var(--bronze)">' + t.resend + "</a></span><b>00:42</b></div></div>" +
      '<button class="a-btn a-submit" type="button">' + D1.icon("arrow", 16) + t.submit + "</button>" +
      '<div class="a-secure">' + D1.icon("shield", 13) + t.secure + "</div>" +
      '<div class="a-idle">' + t.idle + "</div>" +
      '<div class="a-sign-foot"><span><a href="#">' + t.terms + "</a> · <a href=\"#\">" + t.privacy + '</a></span><span class="legal-ar">' + t.cr + "</span></div>" +
      "</section></div>";
  }
})();
