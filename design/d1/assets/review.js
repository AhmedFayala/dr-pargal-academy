/* D1 review runtime: state from query string, toolbar, scaled stage, keyboard. */
(function () {
  "use strict";

  var D1 = window.D1;
  var DIR = window.DIRECTION;
  if (!D1 || !DIR) return;

  var SCREENS = [
    { id: "signin", ar: "الدخول", en: "Sign in" },
    { id: "overview", ar: "نظرة عامة", en: "Overview" },
    { id: "students", ar: "الطلاب", en: "Students" },
    { id: "student", ar: "ملف الطالب", en: "Student detail" },
  ];

  var root = document.documentElement;
  var params = new URLSearchParams(location.search);

  var state = {
    screen: params.get("screen") || "overview",
    lang: params.get("lang") === "en" ? "en" : "ar",
    theme: params.get("theme") === "dark" ? "dark" : "light",
    numerals: params.get("num") === "latn" ? "latn" : "arab",
    solo: params.get("solo") === "1",
  };

  if (state.solo) root.classList.add("solo");
  if (state.solo) {
    document.body.style.background = "transparent";
  }

  D1.numerals.current = state.numerals;

  function store() {
    var q = [];
    if (!state.solo) {
      q.push("screen=" + encodeURIComponent(state.screen));
      q.push("lang=" + state.lang);
      q.push("theme=" + state.theme);
      if (state.numerals !== "arab") q.push("num=" + state.numerals);
      history.replaceState(null, "", location.pathname + "?" + q.join("&"));
    }
    D1.numerals.current = state.numerals;
  }

  /* ---------- toolbar ---------- */
  function toolbar() {
    var bar = document.getElementById("rv-bar");
    if (!bar) return;
    var screens = SCREENS.map(function (s) {
      return '<button type="button" data-screen="' + s.id + '" aria-pressed="' +
        (state.screen === s.id) + '">' + (state.lang === "ar" ? s.ar : s.en) + "</button>";
    }).join("");
    var lb = state.lang === "ar" ? "اللغة" : "Lang";
    var tb = state.lang === "ar" ? "الوضع" : "Theme";
    bar.innerHTML =
      '<div class="rv-brand">' +
      '<a class="rv-back" href="../index.html" title="D1 hub">D1</a>' +
      '<span class="rv-mark">' + D1.arch({ stroke: "#FFFDF7", line: "#E3A85C", width: 3.4 }) + "</span>" +
      "<span><b>" + (state.lang === "ar" ? DIR.ar : DIR.en) + "</b>" +
      "<small>D1 · " + DIR.code + " · " + (state.lang === "ar" ? "مراجعة التصميم" : "Design review") + "</small></span>" +
      '<span class="rv-code">' + DIR.code + "</span></div>" +
      '<div class="rv-tabs" role="group" aria-label="Screen">' + screens + "</div>" +
      '<div class="rv-toggles" role="group" aria-label="Language">' +
      '<span class="rv-label">' + lb + "</span>" +
      '<button type="button" data-lang="ar" aria-pressed="' + (state.lang === "ar") + '">عربي<kbd>L</kbd></button>' +
      '<button type="button" data-lang="en" aria-pressed="' + (state.lang === "en") + '">EN</button></div>' +
      '<div class="rv-toggles" role="group" aria-label="Theme">' +
      '<span class="rv-label">' + tb + "</span>" +
      '<button type="button" data-theme="light" aria-pressed="' + (state.theme === "light") + '">' + (state.lang === "ar" ? "نهاري" : "Light") + "</button>" +
      '<button type="button" data-theme="dark" aria-pressed="' + (state.theme === "dark") + '">' + (state.lang === "ar" ? "ليلي" : "Dark") + "</button></div>" +
      '<div class="rv-toggles" role="group" aria-label="Numerals"><span class="rv-label">' + (state.lang === "ar" ? "الأرقام" : "Digits") + "</span>" +
      '<button type="button" data-num="arab" aria-pressed="' + (state.numerals === "arab") + '">١٢٣</button>' +
      '<button type="button" data-num="latn" aria-pressed="' + (state.numerals === "latn") + '">123</button></div>';

    bar.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.screen) state.screen = b.dataset.screen;
      if (b.dataset.lang) state.lang = b.dataset.lang;
      if (b.dataset.theme) state.theme = b.dataset.theme;
      if (b.dataset.num) state.numerals = b.dataset.num;
      store();
      render();
    });
  }

  /* ---------- note ---------- */
  function note() {
    var el = document.getElementById("rv-note");
    if (!el) return;
    el.innerHTML =
      '<div class="card"><h4>' + (state.lang === "ar" ? "الشخصية" : "Character") + "</h4><p>" +
      (state.lang === "ar" ? DIR.characterAr : DIR.characterEn) + "</p></div>" +
      '<div class="card"><h4>' + (state.lang === "ar" ? "المقابل" : "What it trades") + "</h4><p>" +
      (state.lang === "ar" ? DIR.tradeoffAr : DIR.tradeoffEn) + "</p></div>" +
      '<div class="meta"><span><b>' + SCREENS.filter(function (s) { return s.id === state.screen; })[0][state.lang] + "</b></span>" +
      "<span>" + (state.lang === "ar" ? "اتجاه RTL" : "LTR") + " · " + (state.theme === "light" ? "Light" : "Dark") + "</span>" +
      '<span class="demo">' + (state.lang === "ar" ? "بيانات تجريبية — ليست بيانات طلاب حقيقية" : "Synthetic demo data — not real student data") + "</span>" +
      '<span><a href="?solo=1&screen=' + state.screen + "&lang=" + state.lang + "&theme=" + state.theme + '&num=' + state.numerals +
      '" style="color:inherit;text-decoration:underline">' + (state.lang === "ar" ? "صفحة مستقلة" : "Standalone screen") + "</a></span></div>";
  }

  /* ---------- stage ---------- */
  function scaleToFit() {
    var stage = document.getElementById("rv-stage");
    var box = document.getElementById("rv-scale");
    if (!stage || !box) return;
    if (state.solo) {
      box.style.transform = "none";
      stage.style.height = "900px";
      return;
    }
    var avail = Math.max(320, window.innerWidth - 44);
    var s = Math.min(1, avail / 1440);
    box.style.transform = "scale(" + s + ")";
    stage.style.height = 900 * s + 26 + "px";
  }

  function render() {
    var frame = document.getElementById("frame");
    if (!frame) return;
    frame.setAttribute("lang", state.lang);
    frame.setAttribute("dir", state.lang === "ar" ? "rtl" : "ltr");
    frame.setAttribute("data-theme", state.theme);
    frame.setAttribute("data-num", state.numerals);
    frame.innerHTML = DIR.render({ screen: state.screen, lang: state.lang, theme: state.theme, numerals: state.numerals });
    document.title = (state.lang === "ar" ? DIR.ar : DIR.en) + " — D1";
    toolbar();
    note();
    scaleToFit();
  }

  document.addEventListener("keydown", function (e) {
    if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === "l" || e.key === "L") {
      state.lang = state.lang === "ar" ? "en" : "ar";
      store(); render();
    } else if (e.key === "t" || e.key === "T") {
      state.theme = state.theme === "light" ? "dark" : "light";
      store(); render();
    } else if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
      state.screen = SCREENS[+e.key - 1].id;
      store(); render();
    }
  });

  window.addEventListener("resize", scaleToFit);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", render);
  } else {
    render();
  }

  window.D1Review = { state: state, render: render };
})();
