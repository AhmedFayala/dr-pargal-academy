/* D1 prototype behaviour. One component tree; strings and numbers are locale-aware.
   All people, amounts and dates are synthetic demo data. */
(function () {
  'use strict';

  const qs = new URLSearchParams(location.search);
  const LANG = qs.get('lang') === 'en' ? 'en' : 'ar';
  const THEME = qs.get('theme') === 'dark' ? 'dark' : 'light';
  const STATIC = qs.get('static') === '1';
  const isAR = LANG === 'ar';

  document.documentElement.lang = LANG;
  document.documentElement.dir = isAR ? 'rtl' : 'ltr';
  document.documentElement.dataset.theme = THEME;
  if (STATIC) document.documentElement.dataset.static = '1';
  if (qs.get('glass') === 'off') document.documentElement.dataset.glass = 'off';

  const T = {
    ar: {
      brandSub: 'لوحة الإدارة',
      navLabel: 'الأقسام',
      navOverview: 'نظرة عامة',
      navStudents: 'الطلاب',
      navPayments: 'المدفوعات',
      navCourses: 'الكورسات والمحاضرات',
      navPlans: 'الاشتراكات والخطط',
      navReports: 'التقارير',
      navSettings: 'الإعدادات',
      owner: 'أحمد',
      ownerRole: 'مالك',
      logout: 'تسجيل الخروج',
      search: 'بحث في الطلاب والمدفوعات',
      pageTitle: 'نظرة عامة',
      pageSub: 'ملخص الأكاديمية اليوم.',
      addStudent: 'إضافة طالب',
      kpiStudents: 'الطلاب النشطون',
      kpiStudentsDelta: '12 هذا الشهر',
      kpiRevenue: 'إيرادات الشهر',
      kpiRevenueDelta: '8.4٪ عن نوفمبر',
      kpiRenewals: 'تجديدات خلال 14 يومًا',
      kpiRenewalsDelta: '5 تحتاج متابعة',
      kpiProgress: 'متوسط الإنجاز',
      kpiProgressDelta: '4 نقاط',
      chartTitle: 'الإيرادات',
      chartSub: 'آخر 12 أسبوعًا',
      chartCurrent: 'هذا الفصل',
      chartPrevious: 'الفصل السابق',
      chartTotal: 'إجمالي الفترة',
      todayTitle: 'اليوم',
      todaySub: '3 محاضرات',
      todayLink: 'الجدول',
      attention: '3 إيصالات تحويل بانتظار التحقق',
      attentionLink: 'مراجعة',
      paymentsTitle: 'أحدث المدفوعات',
      paymentsLink: 'كل المدفوعات',
      thStudent: 'الطالب',
      thPlan: 'الخطة',
      thAmount: 'المبلغ',
      thStatus: 'الحالة',
      thDate: 'التاريخ',
      statusPaid: 'مدفوع',
      statusPending: 'قيد التحقق',
      statusFailed: 'مرفوض',
      authEyebrow: 'لوحة الإدارة',
      authQuote: 'سجلٌ يُحفظ بعناية.',
      authQuoteSub: 'الطلاب والمدفوعات والكورسات، في مكان واحد.',
      authCardEyebrow: 'دخول المالكين',
      authTitle: 'تسجيل الدخول',
      authSub: 'أدخل بيانات حسابك، ثم أكّد الدخول من هاتفك.',
      stepAccount: 'الحساب',
      stepConfirm: 'التأكيد',
      email: 'البريد الإلكتروني',
      emailPlaceholder: 'أدخل بريدك الإلكتروني',
      password: 'كلمة المرور',
      passwordPlaceholder: 'أدخل كلمة المرور',
      authNote: 'بعد كلمة المرور: تأكيد على هاتفك.',
      showPassword: 'إظهار كلمة المرور',
      hidePassword: 'إخفاء كلمة المرور',
      submit: 'متابعة',
      sessionIdle: 'قفل تلقائي بعد 15 دقيقة من الخمول',
      sessionCap: 'الحد الأقصى للجلسة 8 ساعات',
      legal: '© 2026 أكاديمية الدكتور برجل',
      privacy: 'سياسة الخصوصية',
      skip: 'تجاوز إلى المحتوى',
      menu: 'فتح القائمة',
      theme: 'تبديل الوضع',
      appearance: 'الوضع',
      language: 'English',
      account: 'حساب أحمد',
      chartTagSuffix: 'ألف',
      lectures: [
        ['18:00', 'التأسيس الشامل', 'الدرس 19 — القواعد الأساسية'],
        ['19:30', 'المراجعة المتقدمة', 'جلسة أسئلة مباشرة'],
        ['21:00', 'حل الامتحانات', 'نموذج 2025']
      ]
    },
    en: {
      brandSub: 'Administration',
      navLabel: 'Sections',
      navOverview: 'Overview',
      navStudents: 'Students',
      navPayments: 'Payments',
      navCourses: 'Courses & lectures',
      navPlans: 'Subscriptions & plans',
      navReports: 'Reports',
      navSettings: 'Settings',
      owner: 'Ahmed',
      ownerRole: 'Owner',
      logout: 'Sign out',
      search: 'Search students and payments',
      pageTitle: 'Overview',
      pageSub: 'The academy at a glance today.',
      addStudent: 'Add student',
      kpiStudents: 'Active students',
      kpiStudentsDelta: '12 this month',
      kpiRevenue: 'Revenue this month',
      kpiRevenueDelta: '8.4% vs November',
      kpiRenewals: 'Renewals in 14 days',
      kpiRenewalsDelta: '5 need follow-up',
      kpiProgress: 'Average completion',
      kpiProgressDelta: '4 points',
      chartTitle: 'Revenue',
      chartSub: 'Last 12 weeks',
      chartCurrent: 'This term',
      chartPrevious: 'Previous term',
      chartTotal: 'Period total',
      todayTitle: 'Today',
      todaySub: '3 lectures',
      todayLink: 'Schedule',
      attention: '3 transfer receipts awaiting review',
      attentionLink: 'Review',
      paymentsTitle: 'Recent payments',
      paymentsLink: 'All payments',
      thStudent: 'Student',
      thPlan: 'Plan',
      thAmount: 'Amount',
      thStatus: 'Status',
      thDate: 'Date',
      statusPaid: 'Paid',
      statusPending: 'Review',
      statusFailed: 'Failed',
      authEyebrow: 'Administration',
      authQuote: 'A record kept with care.',
      authQuoteSub: 'Students, payments and courses, in one calm place.',
      authCardEyebrow: 'Owners’ sign-in',
      authTitle: 'Sign in',
      authSub: 'Enter your account details, then confirm on your phone.',
      stepAccount: 'Account',
      stepConfirm: 'Confirm',
      email: 'Email',
      emailPlaceholder: 'Enter your email',
      password: 'Password',
      passwordPlaceholder: 'Enter your password',
      authNote: 'After your password: a confirmation on your phone.',
      showPassword: 'Show password',
      hidePassword: 'Hide password',
      submit: 'Continue',
      sessionIdle: 'Locks automatically after 15 minutes idle',
      sessionCap: 'Maximum session 8 hours',
      legal: '© 2026 Dr. Pargal Academy',
      privacy: 'Privacy policy',
      skip: 'Skip to content',
      menu: 'Open menu',
      theme: 'Switch appearance',
      appearance: 'Appearance',
      language: 'العربية',
      account: 'Ahmed’s account',
      chartTagSuffix: 'k',
      lectures: [
        ['18:00', 'Complete foundation', 'Lesson 19 — Core rules'],
        ['19:30', 'Advanced review', 'Live Q&A'],
        ['21:00', 'Exam practice', '2025 paper']
      ]
    }
  };
  const t = T[LANG];

  const nf = new Intl.NumberFormat(isAR ? 'ar-EG' : 'en-GB', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat(isAR ? 'ar-EG' : 'en-GB', { maximumFractionDigits: 1 });
  const num = (n) => nf.format(n);
  const pct = (n) => `${nf.format(n)}${isAR ? '٪' : '%'}`;
  const money = (n) => (isAR ? `${nf.format(n)} ج.م` : `EGP ${nf.format(n)}`);
  const date = (iso) => new Intl.DateTimeFormat(isAR ? 'ar-EG' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  }).format(new Date(`${iso}T12:00:00Z`));
  const time = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date(Date.UTC(2026, 11, 12, h, m));
    return new Intl.DateTimeFormat(isAR ? 'ar-EG' : 'en-GB', {
      hour: 'numeric', minute: '2-digit', timeZone: 'UTC'
    }).format(d);
  };

  const pageDate = new Intl.DateTimeFormat(isAR ? 'ar-EG' : 'en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  }).format(new Date(Date.UTC(2026, 11, 12, 12)));

  const kpis = [
    { key: 'students', label: t.kpiStudents, value: num(248), delta: t.kpiStudentsDelta, tone: 'up', icon: 'users', dir: 'up' },
    { key: 'revenue', label: t.kpiRevenue, value: money(48250), delta: t.kpiRevenueDelta, tone: 'up', icon: 'wallet', dir: 'up' },
    { key: 'renewals', label: t.kpiRenewals, value: num(27), delta: t.kpiRenewalsDelta, tone: 'warn', icon: 'clock', dir: 'flat' },
    { key: 'progress', label: t.kpiProgress, value: pct(63), delta: t.kpiProgressDelta, tone: 'up', icon: 'chart', dir: 'up' }
  ];

  const payments = [
    { name: isAR ? 'سلمى عبد الرحمن' : 'Salma Abdelrahman', plan: isAR ? 'خطة الترم' : 'Term plan', method: isAR ? 'إنستاباي' : 'InstaPay', amount: 3200, status: 'paid', date: '2026-12-10' },
    { name: isAR ? 'كريم فؤاد' : 'Karim Fouad', plan: isAR ? 'ربع سنوي' : 'Quarterly', method: isAR ? 'تحويل بنكي' : 'Bank transfer', amount: 1200, status: 'pending', date: '2026-12-08' },
    { name: isAR ? 'نور الدين مصطفى' : 'Nour El-Din Mostafa', plan: isAR ? 'شهري' : 'Monthly', method: isAR ? 'بطاقة — Paymob' : 'Card — Paymob', amount: 450, status: 'failed', date: '2026-12-07' },
    { name: isAR ? 'هدى سمير' : 'Hoda Samir', plan: isAR ? 'خطة الترم' : 'Term plan', method: isAR ? 'إنستاباي' : 'InstaPay', amount: 3200, status: 'paid', date: '2026-12-04' }
  ];
  const statusLabel = { paid: t.statusPaid, pending: t.statusPending, failed: t.statusFailed };
  const statusTone = { paid: 'ok', pending: 'warn', failed: 'bad' };
  const statusIcon = { paid: 'check', pending: 'clock', failed: 'alert' };

  const weeks = [8.2, 9.1, 8.7, 10.4, 11.2, 10.8, 12.6, 13.1, 12.4, 14.8, 15.6, 16.9];
  const prev = [7.4, 8.2, 8.0, 9.1, 9.8, 9.6, 10.9, 11.4, 10.8, 12.6, 13.2, 14.1];
  const total = Math.round(weeks.reduce((a, b) => a + b, 0) * 1000);

  function el(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    return tpl.content.firstElementChild;
  }

  function icon(name, cls) {
    return `<svg class="icon ${cls || ''}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
  }

  function statusPill(status) {
    return `<span class="status" data-tone="${statusTone[status]}">${icon(statusIcon[status], 'icon-xs')}${statusLabel[status]}</span>`;
  }

  function applyText() {
    document.querySelectorAll('[data-t]').forEach((node) => {
      const key = node.dataset.t;
      if (t[key] != null) node.textContent = t[key];
    });
    document.querySelectorAll('[data-t-placeholder]').forEach((node) => {
      const key = node.dataset.tPlaceholder;
      if (t[key] != null) node.setAttribute('placeholder', t[key]);
    });
    document.querySelectorAll('[data-t-label]').forEach((node) => {
      const key = node.dataset.tLabel;
      if (t[key] != null) node.setAttribute('aria-label', t[key]);
    });
    const dateNode = document.querySelector('[data-page-date]');
    if (dateNode) dateNode.textContent = pageDate;

    document.querySelectorAll('.brand-name').forEach((node) => {
      node.textContent = isAR ? 'د. برجل اكاديمي' : 'Dr. Pargal Academy';
    });
    document.querySelectorAll('[data-owner-initial]').forEach((node) => {
      node.textContent = isAR ? 'أ' : 'A';
    });
    document.querySelectorAll('[data-step-num]').forEach((node) => {
      node.textContent = nf.format(Number(node.dataset.stepNum));
    });
  }

  function renderKpis() {
    const host = document.getElementById('kpis');
    if (!host) return;
    host.innerHTML = kpis.map((k) => `
      <article class="card kpi">
        <div class="kpi-top">
          <span class="kpi-label">${k.label}</span>
          ${icon(k.icon, 'kpi-icon icon-sm')}
        </div>
        <div class="kpi-value">${k.value}</div>
        <div class="kpi-delta" data-tone="${k.tone}">
          ${k.dir === 'up' ? icon('arrowUp', 'icon-xs') : k.dir === 'down' ? icon('arrowDown', 'icon-xs') : icon('clock', 'icon-xs')}
          <span>${k.delta}</span>
        </div>
      </article>`).join('');
  }

  function renderToday() {
    const host = document.getElementById('today-list');
    if (!host) return;
    host.innerHTML = t.lectures.map(([h, title, meta]) => `
      <li class="today-row">
        <span class="today-time">${time(h)}</span>
        <span>
          <span class="today-title">${title}</span>
          <span class="today-meta">${meta}</span>
        </span>
        ${icon('chevron', 'icon-sm icon-direction')}
      </li>`).join('');
  }

  function renderPayments() {
    const table = document.getElementById('payments-body');
    const list = document.getElementById('record-list');
    if (table) {
      table.innerHTML = payments.map((p) => `
        <tr>
          <td>
            <div class="cell-name">${p.name}</div>
            <div class="cell-meta">${p.method}</div>
          </td>
          <td>${p.plan}</td>
          <td class="num">${money(p.amount)}</td>
          <td>${statusPill(p.status)}</td>
          <td>${date(p.date)}</td>
        </tr>`).join('');
    }
    if (list) {
      list.innerHTML = payments.map((p) => `
        <article class="record">
          <div class="record-top">
            <span class="record-name">${p.name}</span>
            <span class="record-amount">${money(p.amount)}</span>
          </div>
          <div class="record-meta">
            <span>${p.plan}</span><span class="dot"></span><span>${p.method}</span><span class="dot"></span><span>${date(p.date)}</span>
          </div>
          <div class="record-bottom">${statusPill(p.status)}</div>
        </article>`).join('');
    }
  }

  function renderChart() {
    const host = document.getElementById('chart');
    if (!host) return;
    const mobile = window.innerWidth < 768;
    const W = mobile ? 360 : 640;
    const H = mobile ? 200 : 230;
    const padX = mobile ? 54 : 54;
    const padTop = 18;
    const padBottom = 30;
    const min = 0;
    const max = 18;
    const plotW = W - padX * 2;
    const plotH = H - padTop - padBottom;
    const x = (i) => isAR
      ? padX + plotW - (i / (weeks.length - 1)) * plotW
      : padX + (i / (weeks.length - 1)) * plotW;
    const y = (v) => padTop + plotH - ((v - min) / (max - min)) * plotH;

    const line = (arr) => arr.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
    const area = `${line(weeks)} L${x(weeks.length - 1).toFixed(2)},${padTop + plotH} L${x(0).toFixed(2)},${padTop + plotH} Z`;

    const yLabel = (v) => {
      if (v === 0) return '0';
      if (!isAR) return `${v}k`;
      return v === 6 ? '٦ آلاف' : `${num(v)} ألف`;
    };
    const grid = [0, 6, 12, 18].map((v) => `
      <line class="chart-grid" x1="${padX}" x2="${W - padX}" y1="${y(v)}" y2="${y(v)}"/>
      <text class="chart-axis" x="${isAR ? W - 6 : 6}" y="${y(v) + 4}" text-anchor="${isAR ? 'end' : 'start'}">${yLabel(v)}</text>`).join('');

    const tickIdx = mobile ? [0, 4, 8, 11] : [0, 2, 4, 6, 8, 10];
    const ticks = tickIdx.map((i) => {
      const d = new Date(Date.UTC(2026, 8, 23 + i * 7));
      const label = new Intl.DateTimeFormat(isAR ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
      return `<text class="chart-axis ${i === 11 ? 'is-dense' : ''}" x="${x(i)}" y="${H - 8}" text-anchor="middle">${label}</text>`;
    }).join('');

    const last = weeks[weeks.length - 1];
    const lx = x(weeks.length - 1);
    const ly = y(last);
    const tagW = mobile ? 62 : 66;
    const tagX = Math.min(Math.max(lx - tagW / 2, padX), W - padX - tagW);
    const tagY = ly > padTop + 34 ? ly - 30 : ly + 10;
    const tag = `
      <g class="chart-tag">
        <rect x="${tagX}" y="${tagY}" width="${tagW}" height="20" rx="6"/>
        <text x="${tagX + tagW / 2}" y="${tagY + 14}" text-anchor="middle">${nf1.format(last)} ${t.chartTagSuffix}</text>
      </g>`;

    host.innerHTML = `
      <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t.chartTitle} — ${t.chartSub}">
        <defs>
          <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--c-chart-1)" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="var(--c-chart-1)" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${grid}
        <path class="chart-area" d="${area}"/>
        <path class="chart-prev" d="${line(prev)}"/>
        <path class="chart-line" d="${line(weeks)}"/>
        <circle class="chart-dot" cx="${lx}" cy="${ly}" r="4"/>
        ${tag}
        ${ticks}
      </svg>`;
  }

  function wireChrome() {
    const themeBtns = document.querySelectorAll('[data-action="theme"]');
    themeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        themeBtns.forEach((b) => {
          const use = b.querySelector('use');
          if (use) use.setAttribute('href', next === 'dark' ? '#i-sun' : '#i-moon');
        });
      });
    });
    document.querySelectorAll('[data-action="lang"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const url = new URL(location.href);
        url.searchParams.set('lang', isAR ? 'en' : 'ar');
        location.href = url.toString();
      });
    });
    const menu = document.querySelector('[data-action="menu"]');
    const sidebar = document.getElementById('sidebar');
    const scrim = document.getElementById('scrim');
    if (menu && sidebar && scrim) {
      const setOpen = (open) => {
        sidebar.dataset.open = String(open);
        scrim.dataset.open = String(open);
        menu.setAttribute('aria-expanded', String(open));
      };
      menu.addEventListener('click', () => setOpen(sidebar.dataset.open !== 'true'));
      scrim.addEventListener('click', () => setOpen(false));
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') setOpen(false);
      });
    }

    const reveal = document.querySelector('[data-action="reveal"]');
    const password = document.getElementById('password');
    if (reveal && password) {
      reveal.addEventListener('click', () => {
        const show = password.type === 'password';
        password.type = show ? 'text' : 'password';
        reveal.setAttribute('aria-label', show ? t.hidePassword : t.showPassword);
      });
    }
  }

  applyText();
  renderKpis();
  renderToday();
  renderPayments();
  renderChart();
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(renderChart, 120);
  });
  const totalNode = document.getElementById('chart-total');
  if (totalNode) totalNode.textContent = money(total);
  wireChrome();
})();
