/* Direction B — The Majlis. Screens: sign-in, overview, students, student detail. */
(function () {
  "use strict";
  var D1 = window.D1;
  var L = D1.L;

  window.DIRECTION = {
    code: "B",
    ar: "المجلس",
    en: "The Majlis",
    characterAr: "يمنح الأكاديمية حضورًا كريمًا ودافئًا: عمق الصنوبري، رملٌ كريمي، وأقواسٌ ناعمة تجعل الإدارة تبدو شخصية لا بيروقراطية.",
    characterEn: "Gives the academy a hospitable, premium presence: deep pine, warm sand and soft arches make administration feel personal rather than bureaucratic.",
    tradeoffAr: "يقايض الكثافة بالمساحة: بطاقات وأقواس وتباعد سخي تعني سجلاتٍ أقل على الشاشة وتمريرًا أطول.",
    tradeoffEn: "Trades density for space: cards, arches and generous spacing mean fewer records per screen and more scrolling.",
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
  function brand(lang) {
    return '<div class="b-brand"><span class="tile">' + D1.arch({ stroke: "currentColor", line: "var(--bronze)", width: 3.4 }) +
      '</span><span class="t">' + (lang === "ar" ? "<b>" + D1.brand.ar + "</b><span>الإدارة</span>" : "<b>Dr. Pargal</b><span>Academy admin</span>") + "</span></div>";
  }

  function sidebar(lang, active) {
    var items = D1.sections.map(function (s) {
      var cur = s.id === active || (active === "student" && s.id === "students");
      return '<a href="#"' + (cur ? ' aria-current="page"' : "") + ">" + D1.icon(s.icon, 18) + L(s, lang) + "</a>";
    }).join("");
    return '<aside class="b-side">' + brand(lang) + '<nav class="b-nav">' + items + "</nav><div class=\"spacer\"></div>" +
      '<div class="b-owners"><div class="lbl">' + (lang === "ar" ? "مالكا الأكاديمية" : "Academy owners") + '</div>' +
      '<div class="stack"><span class="av">' + D1.owners[0].initial + '</span><span class="av">' + D1.owners[1].initial + '</span>' +
      '<div class="row"><b>' + D1.owners[0][lang] + " · " + D1.owners[1][lang] + "</b><span>" +
      (lang === "ar" ? "صلاحية كاملة" : "full access") + "</span></div></div></div>" +
      '<div class="ver">' + (lang === "ar" ? "الإصدار ١٫٠ · سجل الإدارة" : "v1.0 · admin record") + "</div></aside>";
  }

  function topbar(lang, title, sub) {
    return '<header class="b-top"><div><div class="b-hi">' + (lang === "ar" ? "مساء الخير، أحمد" : "Good evening, Ahmed") +
      "</div><h1>" + title + "</h1></div><div class=\"spacer\"></div>" +
      '<label class="b-search">' + D1.icon("search", 16) + '<input type="search" placeholder="' +
      (lang === "ar" ? "ابحث عن طالب أو دفعة" : "Search a student or payment") + '" /></label>' +
      '<button class="b-icbtn" type="button" aria-label="' + (lang === "ar" ? "التنبيهات" : "Notifications") + '">' +
      D1.icon("bell", 18) + '<span class="dot"></span></button>' +
      '<div class="b-user"><span class="av">' + D1.owners[0].initial + '</span><span class="who"><b>' + D1.owners[0][lang] +
      "</b><span>" + (lang === "ar" ? "مالك" : "Owner") + "</span></span>" + D1.icon("chevron", 14) + "</div></header>";
  }

  function shell(lang, active, content, title, sub) {
    return '<div class="b-app">' + sidebar(lang, active) + '<main class="b-main">' +
      topbar(lang, title || (lang === "ar" ? "نظرة عامة" : "Overview"), sub) + '<div class="b-page">' + content + "</div></main></div>";
  }

  /* ---------- pieces ---------- */
  function tag(status, lang) {
    var s = D1.status[status];
    return '<span class="b-tag" data-tone="' + s.tone + '">' + L(s, lang) + "</span>";
  }

  function kpis(lang) {
    var icons = { active: "users", revenue: "wallet", renew: "refresh", hours: "clock" };
    return D1.kpis.map(function (k) {
      var delta = (k.delta > 0 ? "+" : "−") + D1.num(Math.abs(k.delta), lang, { decimals: 1 }) + (lang === "ar" ? "٪" : "%");
      return '<div class="b-kpi"><div class="row"><span class="icw">' + D1.icon(icons[k.key], 16) +
        '</span><span class="delta" data-dir="' + k.dir + '">' + delta + "</span></div>" +
        '<div class="lbl">' + L(k, lang) + '</div><div class="val">' + D1.num(k.value, lang) +
        (k.money ? "<small>" + (lang === "ar" ? "ج.م" : "EGP") + "</small>" : "") + "</div></div>";
    }).join("");
  }

  function areaChart(lang) {
    var w = 760, h = 292;
    var rtl = lang === "ar";
    var top = 22, bottom = 34;
    var plotL = rtl ? 26 : 12;
    var plotR = rtl ? w - 12 : w - 26;
    var max = 90000;
    var n = D1.months.length;
    var step = (plotR - plotL) / (n - 1);
    function x(i) { return rtl ? plotR - i * step : plotL + i * step; }
    function y(v) { return top + (1 - v / max) * (h - top - bottom); }
    var pts = D1.months.map(function (m, i) { return x(i) + "," + y(m.revenue); });
    var area = "M" + x(0) + "," + (h - bottom) + " L" + pts.join(" L") + " L" + x(n - 1) + "," + (h - bottom) + " Z";
    var grid = [30000, 60000, 90000].map(function (v) {
      return '<line x1="' + plotL + '" x2="' + plotR + '" y1="' + y(v) + '" y2="' + y(v) +
        '" stroke="var(--line-2)" stroke-width="1" stroke-dasharray="2 6" stroke-opacity="0.7"/>';
    }).join("");
    var dots = D1.months.map(function (m, i) {
      return '<circle cx="' + x(i) + '" cy="' + y(m.revenue) + '" r="' + (i === n - 1 ? 4 : 2.4) +
        '" fill="' + (i === n - 1 ? "var(--bronze)" : "var(--surface)") + '" stroke="var(--bronze)" stroke-width="1.6"/>';
    }).join("");
    var labels = D1.months.map(function (m, i) {
      return '<text x="' + x(i) + '" y="' + (h - 10) + '" text-anchor="middle" font-family="IBMPlexSansArabic, Inter, sans-serif" font-size="10" fill="var(--ink-3)">' + L(m, lang) + "</text>";
    }).join("");
    return '<svg viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' +
      (lang === "ar" ? "منحنى الإيراد الشهري" : "Monthly revenue curve") + '">' +
      '<defs><linearGradient id="bFill" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" style="stop-color:var(--pine);stop-opacity:0.24"/>' +
      '<stop offset="100%" style="stop-color:var(--pine);stop-opacity:0"/></linearGradient></defs>' +
      grid + '<path d="' + area + '" fill="url(#bFill)"/>' +
      '<polyline points="' + pts.join(" ") + '" fill="none" stroke="var(--pine)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots + labels + "</svg>";
  }

  function donut(lang) {
    var r = 46, c = 2 * Math.PI * r;
    var parts = [{ p: 46, c: "var(--data)" }, { p: 31, c: "var(--bronze)" }, { p: 23, c: "var(--line-2)" }];
    var off = 0;
    var arcs = parts.map(function (s) {
      var len = (s.p / 100) * c;
      var el = '<circle cx="59" cy="59" r="' + r + '" fill="none" stroke="' + s.c + '" stroke-width="12" stroke-linecap="round"' +
        ' stroke-dasharray="' + (len - 4) + " " + (c - len + 4) + '" stroke-dashoffset="' + (-off) + '"/>';
      off += len;
      return el;
    }).join("");
    var legend = [["خطة الترم", 23], ["ربع سنوي", 31], ["شهري", 46]].map(function (x, i) {
      var colors = ["var(--line-2)", "var(--bronze)", "var(--data)"];
      return '<div class="l"><span class="sw" style="background:' + colors[i] + '"></span>' + (lang === "ar" ? x[0] : ["Term", "Quarterly", "Monthly"][i]) +
        "<b>" + D1.pct(x[1], lang) + "</b></div>";
    }).join("");
    return '<div class="b-donut"><div class="wrap"><svg width="118" height="118" viewBox="0 0 118 118">' +
      '<circle cx="59" cy="59" r="46" fill="none" stroke="var(--tint)" stroke-width="12"/>' +
      '<g transform="rotate(-90 59 59)">' + arcs + "</g></svg>" +
      '<div class="center"><div><b>' + D1.num(412, lang) + "</b><span>" + (lang === "ar" ? "طالبًا" : "students") + "</span></div></div></div>" +
      '<div class="b-legend">' + legend + "</div></div>";
  }

  /* ---------- overview ---------- */
  function overview(lang) {
    var renew = D1.expiring.slice(0, 4).map(function (e) {
      return '<div class="row"><div class="who"><b>' + L(e, lang) + "</b><span>" + (lang === "ar" ? "خطة " : "Plan ") +
        L({ ar: e.planAr, en: e.planEn }, lang) + "</span></div><span class=\"when\">" +
        (lang === "ar" ? D1.num(e.days, lang) + " أيام" : e.days + " days") + '</span><span class="amt">' +
        D1.money(e.amount, lang) + "</span></div>";
    }).join("");
    var pays = D1.payments.slice(0, 4).map(function (p) {
      return "<tr><td class=\"name\">" + L(p, lang) + "</td><td>" + L({ ar: p.kindAr, en: p.kindEn }, lang) +
        '</td><td><bdi class="num">' + D1.money(p.amount, lang) + "</bdi></td><td>" + tag(p.status, lang) + "</td></tr>";
    }).join("");
    return '<div class="b-kpis">' + kpis(lang) + "</div>" +
      '<div class="b-grid"><section class="b-card"><div class="head"><h3>' +
      (lang === "ar" ? "الإيراد الشهري" : "Monthly revenue") + '</h3><span class="note">' +
      (lang === "ar" ? "آخر ٨ أشهر" : "last 8 months") + '</span><span class="spacer"></span>' +
      '<div style="display:flex;align-items:center;gap:7px"><b style="font-size:calc(17px*var(--ts));font-weight:600">' +
      D1.num(84500, lang) + ' <span style="font-size:9px;color:var(--ink-3);font-weight:400">' + (lang === "ar" ? "ج.م" : "EGP") +
      '</span></b><span class="b-tag" data-tone="ok" style="direction:ltr">+٨٫١٪</span></div></div>' +
      '<div class="b-chart">' + areaChart(lang) + "</div></section>" +
      '<aside class="b-card b-archcard"><div class="head"><h3>' + (lang === "ar" ? "تجديدات قريبة" : "Renewals due") +
      '</h3><span class="note">' + (lang === "ar" ? "٢٧ خلال ١٤ يومًا" : "27 in 14 days") + '</span></div>' +
      '<div class="b-list">' + renew + '</div><div class="foot"><button type="button">' +
      (lang === "ar" ? "عرض الاشتراكات والخطط" : "View subscriptions & plans") + "</button></div></aside></div>" +
      '<div class="b-bottom"><section class="b-card"><div class="head"><h3>' +
      (lang === "ar" ? "آخر المدفوعات" : "Recent payments") + '</h3><span class="spacer"></span><a href="#">' +
      (lang === "ar" ? "عرض الكل" : "View all") + "</a></div>" +
      '<table class="b-table"><thead><tr><th>' + (lang === "ar" ? "الطالب" : "Student") + "</th><th>" +
      (lang === "ar" ? "البيان" : "Description") + "</th><th>" + (lang === "ar" ? "المبلغ" : "Amount") + "</th><th>" +
      (lang === "ar" ? "الحالة" : "Status") + "</th></tr></thead><tbody>" + pays + "</tbody></table></section>" +
      '<aside class="b-card"><div class="head"><h3>' + (lang === "ar" ? "توزيع الخطط" : "Plan mix") +
      '</h3><span class="note">' + (lang === "ar" ? "٤١٢ طالبًا" : "412 students") + "</span></div>" + donut(lang) +
      '<div class="foot"><button type="button">' + (lang === "ar" ? "إدارة الخطط" : "Manage plans") + "</button></div></aside></div>";
  }

  /* ---------- students ---------- */
  function ring(pct) {
    var r = 19, c = 2 * Math.PI * r;
    var len = (pct / 100) * c;
    return '<div class="b-ring"><svg width="46" height="46" viewBox="0 0 46 46">' +
      '<circle cx="23" cy="23" r="' + r + '" fill="none" stroke="var(--tint)" stroke-width="4"/>' +
      '<circle cx="23" cy="23" r="' + r + '" fill="none" stroke="var(--data)" stroke-width="4" stroke-linecap="round" ' +
      'stroke-dasharray="' + len + " " + (c - len) + '"/></svg><span class="pct">' + pct + "%</span></div>";
  }

  function students(lang) {
    var cards = D1.students.slice(0, 10).map(function (s) {
      var plan = D1.plan(s.plan);
      return '<div class="b-student"><span class="av">' + D1.initials(L(s, lang)) + '</span><div class="body"><b>' +
        L(s, lang) + '</b><div class="meta"><span class="mono">' + s.id + '</span><span class="dotsep"></span><span>' +
        L(plan, lang) + '</span></div><div class="tags">' + tag(s.status, lang) + '<span class="last">' +
        (lang === "ar" ? "آخر نشاط " + D1.date(s.last, lang) : "active " + D1.date(s.last, lang)) + "</span></div></div>" +
        ring(s.progress) + "</div>";
    }).join("");
    return '<div style="display:flex;align-items:flex-end;gap:12px"><div><div class="b-hi">' +
      (lang === "ar" ? "٣٨٢ نشطًا من ٤١٢ مسجلًا" : "382 active of 412 registered") + '</div><h1 style="font-size:calc(27px*var(--ts));font-weight:600">' +
      (lang === "ar" ? "الطلاب" : "Students") + '</h1></div><div style="flex:1"></div>' +
      '<button class="b-pill-btn" type="button">' + D1.icon("download", 14) + (lang === "ar" ? "تصدير" : "Export") + '</button>' +
      '<button class="b-pill-btn primary" type="button">' + D1.icon("plus", 14) + (lang === "ar" ? "إضافة طالب" : "Add student") + "</button></div>" +
      '<div class="b-filters"><button class="b-chip" aria-pressed="true" type="button">' + (lang === "ar" ? "الكل ٤١٢" : "All 412") + "</button>" +
      '<button class="b-chip" aria-pressed="false" type="button">' + (lang === "ar" ? "نشط ٣٥٥" : "Active 355") + "</button>" +
      '<button class="b-chip" aria-pressed="false" type="button">' + (lang === "ar" ? "قرب الانتهاء ٢٧" : "Expiring 27") + "</button>" +
      '<button class="b-chip" aria-pressed="false" type="button">' + (lang === "ar" ? "موقوف ١٨" : "Paused 18") + "</button>" +
      '<div class="spacer"></div><span class="b-sort">' + D1.icon("filter", 13) + (lang === "ar" ? "مرتب: آخر نشاط" : "Sorted: last active") + "</span></div>" +
      '<div class="b-cards">' + cards + "</div>" +
      '<div class="b-pager"><span>' + (lang === "ar" ? "عرض ١–١٠ من ٤١٢" : "Showing 1–10 of 412") + '</span><div class="spacer"></div>' +
      '<button type="button">‹</button><button type="button" aria-current="true">١</button><button type="button">٢</button><button type="button">٣</button><button type="button">›</button></div>';
  }

  /* ---------- student detail ---------- */
  function studentDetail(lang) {
    var s = D1.student;
    var plan = D1.plan(s.plan);
    var courses = s.courses.map(function (c) {
      var pct = Math.round((c.done / c.total) * 100);
      return '<div class="b-course"><div class="r1"><b>' + L(c, lang) + "</b><span>" + L({ ar: c.lastAr, en: c.lastEn }, lang) +
        '</span><span class="pct">' + D1.num(c.done, lang) + "/" + D1.num(c.total, lang) + "</span></div>" +
        '<div class="b-bar"><i style="inline-size:' + pct + '%"></i></div>' +
        '<div class="sub"><span>' + (lang === "ar" ? "مكتمل " : "Completed ") + D1.pct(pct, lang) + "</span><span>" +
        (lang === "ar" ? "آخر درس " + L({ ar: c.lastAr, en: c.lastEn }, lang) : "last: " + L({ ar: c.lastAr, en: c.lastEn }, lang)) + "</span></div></div>";
    }).join("");
    var pays = s.payments.map(function (p) {
      return '<tr><td>' + L({ ar: p.dateAr, en: p.dateEn }, lang) + '</td><td class="name">' +
        L({ ar: p.kindAr, en: p.kindEn }, lang) + '</td><td><bdi class="num">' + D1.money(p.amount, lang) + "</bdi></td><td>" +
        tag(p.status, lang) + "</td></tr>";
    }).join("");
    var acts = s.activity.map(function (a) {
      return '<div class="ev"><span class="dot"></span><div><p>' + L(a, lang) + "</p><span>" +
        L({ ar: a.whenAr, en: a.whenEn }, lang) + "</span></div></div>";
    }).join("");
    return '<div class="b-hero"><span class="av">' + D1.initials(L(s, lang)) + '</span><div class="id"><h1>' + L(s, lang) +
      '</h1><div class="meta"><span class="mono">' + s.id + "</span><span>·</span><span>" + s.phone + "</span><span>·</span><span>" +
      (lang === "ar" ? "انضم " : "joined ") + L({ ar: s.joinedAr, en: s.joinedEn }, lang) + "</span></div></div>" +
      '<div class="stats"><div class="stat"><span>' + (lang === "ar" ? "الخطة" : "Plan") + "</span><b>" + L(plan, lang) + "</b></div>" +
      '<div class="stat"><span>' + (lang === "ar" ? "الحالة" : "Status") + "</span><b>" + L(D1.status[s.status], lang) + "</b></div>" +
      '<div class="stat"><span>' + (lang === "ar" ? "التجديد" : "Renews") + "</span><b>" + L({ ar: s.nextRenewalAr, en: s.nextRenewalEn }, lang) + "</b></div>" +
      '<div class="stat"><span>' + (lang === "ar" ? "المدفوع" : "Paid") + "</span><b>" + D1.money(s.totalPaid, lang) + "</b></div></div>" +
      '<div class="cta"><button class="b-pill-btn" type="button">' + D1.icon("mail", 14) + (lang === "ar" ? "رسالة" : "Message") + "</button>" +
      '<button class="b-pill-btn primary" type="button">' + D1.icon("refresh", 14) + (lang === "ar" ? "تجديد" : "Renew") + "</button></div></div>" +
      '<div class="b-tabs" role="tablist"><button role="tab" aria-selected="true">' + (lang === "ar" ? "نظرة عامة" : "Overview") + "</button>" +
      '<button role="tab" aria-selected="false">' + (lang === "ar" ? "المدفوعات" : "Payments") + "</button>" +
      '<button role="tab" aria-selected="false">' + (lang === "ar" ? "التقدم" : "Progress") + "</button>" +
      '<button role="tab" aria-selected="false">' + (lang === "ar" ? "الملاحظات" : "Notes") + "</button></div>" +
      '<div class="b-detail"><div class="b-col"><section class="b-card"><div class="head"><h3>' +
      (lang === "ar" ? "تقدم الكورسات" : "Course progress") + '</h3><span class="note">' +
      (lang === "ar" ? "٤ كورسات · ٦٢ محاضرة" : "4 courses · 62 lectures") + '</span></div><div style="padding:6px 0 8px">' + courses + "</div></section>" +
      '<section class="b-card"><div class="head"><h3>' + (lang === "ar" ? "سجل المدفوعات" : "Payment history") +
      '</h3><span class="spacer"></span><a href="#">' + (lang === "ar" ? "كل السجل" : "Full history") + "</a></div>" +
      '<table class="b-table"><thead><tr><th>' + (lang === "ar" ? "التاريخ" : "Date") + "</th><th>" +
      (lang === "ar" ? "البيان" : "Description") + "</th><th>" + (lang === "ar" ? "المبلغ" : "Amount") + "</th><th>" +
      (lang === "ar" ? "الحالة" : "Status") + "</th></tr></thead><tbody>" + pays + "</tbody></table></section></div>" +
      '<aside class="b-col"><section class="b-card"><div class="head"><h3>' + (lang === "ar" ? "بيانات التواصل" : "Contact") +
      '</h3></div><div class="b-contact">' +
      '<div class="l">' + D1.icon("phone", 14) + '<bdi class="m">' + s.phone + "</bdi></div>" +
      '<div class="l">' + D1.icon("mail", 14) + '<bdi class="m">' + s.email + "</bdi></div>" +
      '<div class="l">' + D1.icon("shield", 14) + (lang === "ar" ? "موثّق بالجوال" : "Phone verified") + "</div>" +
      '<div class="l">' + D1.icon("clock", 14) + (lang === "ar" ? "آخر نشاط " : "last active ") + L({ ar: s.lastAr, en: s.lastEn }, lang) + "</div></div></section>" +
      '<section class="b-card" style="flex:1"><div class="head"><h3>' + (lang === "ar" ? "آخر النشاط" : "Recent activity") +
      '</h3></div><div class="b-activity">' + acts + "</div></section>" +
      '<section class="b-card"><div class="head"><h3>' + (lang === "ar" ? "ملاحظة المالكين" : "Owners' note") +
      '</h3></div><div class="b-note"><div class="txt">' +
      (lang === "ar" ? "طلبت تمديدًا بعد الامتحانات، وتم التأكيد هاتفيًا في ١٠ ديسمبر." : "Asked for an extension after the exams; confirmed by phone on 10 December.") +
      "</div></div></section></aside></div>";
  }

  /* ---------- sign in ---------- */
  function signin(lang) {
    var t = lang === "ar" ? {
      kicker: "دخول الإدارة", h1: "أهلًا بعودتك", sub: "سجّل الدخول لمتابعة سجل الأكاديمية.",
      s1: "الحساب", s2: "التأكيد بالجوال", email: "البريد", pass: "كلمة المرور", edit: "تعديل",
      code: "رمز التأكيد", sent: "أُرسل إلى ‎+20 100 ••• 7742‎", resend: "إعادة الإرسال", timer: "٠٠:٤٢",
      submit: "تأكيد الدخول", idle: "تنتهي الجلسة تلقائيًا بعد ٣٠ دقيقة من عدم النشاط، ويُطلب الدخول من جديد.",
      terms: "سياسة الاستخدام", privacy: "الخصوصية", cr: "© ٢٠٢٦ أكاديمية الدكتور برجل",
      quote: "بيتٌ للعلم، وسجلٌ يُحفظ بعناية.",
      lead: "كل ما يخص طلابك ومدفوعاتك وكورساتك، في مكان واحد هادئ.",
      owners: "أحمد ومحمد — مالكان", legal: "أكاديمية الدكتور برجل",
    } : {
      kicker: "ADMINISTRATION", h1: "Welcome back", sub: "Sign in to continue to the academy record.",
      s1: "Account", s2: "Mobile confirmation", email: "Email", pass: "Password", edit: "Edit",
      code: "Confirmation code", sent: "Sent to +20 100 ••• 7742", resend: "Resend", timer: "00:42",
      submit: "Confirm sign-in", idle: "The session ends automatically after 30 minutes of inactivity and asks you to sign in again.",
      terms: "Terms of use", privacy: "Privacy", cr: "© 2026 Dr. Pargal Academy",
      quote: "A house of learning, and a record kept with care.",
      lead: "Everything about your students, payments and courses, in one calm place.",
      owners: "Ahmed & Mohamed — owners", legal: "Dr. Pargal Academy",
    };
    var digits = ["٤", "٩", "٢", "٧"];
    var code = digits.map(function (d) { return '<i class="filled">' + d + "</i>"; }).join("") + "<i></i><i class=\"caret\"></i>";
    return '<div class="b-sign"><section class="b-portal"><div class="archline"></div>' +
      '<div class="mark"><span class="tile">' + D1.arch({ stroke: "currentColor", line: "var(--bronze)", width: 3.4 }) +
      '</span><span class="t"><b>' + (lang === "ar" ? D1.brand.ar : "Dr. Pargal") + '</b><span>' +
      (lang === "ar" ? "أكاديمية" : "Academy") + "</span></span></div>" +
      '<div class="center"><div class="eyebrow">' + (lang === "ar" ? "الإدارة · منذ ٢٠٢٦" : "ADMINISTRATION · SINCE 2026") + "</div>" +
      "<h2>" + t.quote + "</h2><p>" + t.lead + "</p></div>" +
      '<div class="bottom"><div class="owners"><div class="stack"><span class="a">أ</span><span class="a">م</span></div><span>' +
      t.owners + '</span></div><div class="legal">' + t.legal + "<br>AR / EN · LIGHT / DARK</div></div></section>" +
      '<section class="b-sign-form"><div class="b-formcard"><div class="kicker"><span>' + t.kicker + "</span><span>" +
      (lang === "ar" ? "للمالكين فقط" : "OWNERS ONLY") + "</span></div>" +
      "<h1>" + t.h1 + "</h1><p class=\"sub\">" + t.sub + "</p>" +
      '<div class="b-steps"><span class="b-step" data-state="done"><b>١</b>' + t.s1 + '</span><span class="b-stepline"></span>' +
      '<span class="b-step" data-state="active"><b>٢</b>' + t.s2 + "</span></div>" +
      '<div class="b-acct"><div class="r">' + D1.icon("mail", 15) + '<span class="v mono">ahmed@example.com</span><a href="#">' + t.edit + "</a></div>" +
      '<div class="r">' + D1.icon("lock", 15) + '<span class="v mono">••••••••••</span><a href="#">' + t.edit + "</a></div></div>" +
      '<div class="b-label"><span>' + t.code + "</span><span>" + t.sent + "</span></div>" +
      '<div class="b-code">' + code + "</div>" +
      '<div class="b-hint"><span>' + (lang === "ar" ? "لم يصلك الرمز؟" : "No code?") + ' <a href="#" style="color:var(--bronze)">' + t.resend + "</a></span><b>" + t.timer + "</b></div>" +
      '<button class="b-submit" type="button">' + D1.icon("arrow", 16) + t.submit + "</button>" +
      '<div class="b-idle">' + D1.icon("shield", 15) + "<span>" + t.idle + "</span></div>" +
      '<div class="b-formfoot"><span><a href="#">' + t.terms + '</a> · <a href="#">' + t.privacy + "</a></span><span>" + t.cr + "</span></div>" +
      "</div></section></div>";
  }
})();
