/* =========================================================================
   منطق المتجر: يقرا اللقطة الثابتة (data/catalog.json) ويرندر منها.
   مفيش أرقام مخترعة: التقييمات بتظهر من فايربيز بس، ولو مفيش تقييمات
   الصفحة بتقول كده بالنص. مفيش عدّاد تحميلات لأنه مش متسجّل في أي مكان.
   ========================================================================= */
(function () {
  var SNAPSHOT = 'data/catalog.json';
  var state = { apps: [], live: false, generatedAt: null, error: null, query: '', category: '', filtersOpen: false };

  /* ---------- أدوات صغيرة ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function mb(bytes) {
    if (!bytes) return '';
    return (bytes / 1048576).toFixed(1) + ' م.ب';
  }
  function dateAr(iso) {
    if (!iso) return '';
    try { return new Date(iso).toLocaleDateString('ar-EG', { day: '2-digit', month: 'long', year: 'numeric' }); }
    catch (e) { return ''; }
  }
  function brand() { return window.BRAND || {}; }
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .trim();
  }
  function sortApps(list) {
    return list.slice().sort(function (a, b) {
      return (a.order == null ? 99 : a.order) - (b.order == null ? 99 : b.order);
    });
  }
  function visibleApps() {
    return state.apps.filter(function (a) { return a.status !== 'hidden'; });
  }
  function appHref(app) { return 'app.html?app=' + encodeURIComponent(app.slug); }

  /* ---------- أيقونات ---------- */
  var ICON = {
    search: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>',
    filter: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M7 12h10M10 17h4"/></svg>',
    home: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/></svg>',
    grid: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
    app: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v11m0 0 4-4m-4 4-4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6l6 6-6 6"/></svg>',
    tools: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6a3.5 3.5 0 0 0 4.7 4.7l-8 8a2.6 2.6 0 0 1-3.7-3.7l8-8z"/><path d="M5 19l1.5 1.5"/></svg>',
    video: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="4"/><path d="M10.5 9.5l5 2.5-5 2.5z"/></svg>',
    music: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="17" r="2.6"/><circle cx="17.5" cy="15" r="2.6"/><path d="M9.6 17V7l10.5-2v10"/></svg>',
    all: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="7" cy="7" r="2.6"/><circle cx="17" cy="7" r="2.6"/><circle cx="7" cy="17" r="2.6"/><circle cx="17" cy="17" r="2.6"/></svg>'
  };

  /* ---------- النجوم ---------- */
  function starsHtml(avg, size) {
    var pct = Math.max(0, Math.min(100, (Number(avg) || 0) / 5 * 100));
    return '<span class="stars' + (size ? ' ' + size : '') + '" role="img" aria-label="' +
      (Number(avg) || 0).toFixed(1) + ' من 5">' +
      '<span class="stars-bg" aria-hidden="true">★★★★★</span>' +
      '<span class="stars-fg" aria-hidden="true" style="width:' + pct.toFixed(1) + '%">★★★★★</span>' +
      '</span>';
  }
  function ratingOf(app) {
    return (app.rating && app.rating.count) ? app.rating : null;
  }

  /* ---------- اللقطة ---------- */
  async function readSnapshot() {
    try {
      var r = await fetch(SNAPSHOT, { cache: 'no-store' });
      if (!r.ok) throw new Error('catalog ' + r.status);
      var data = await r.json();
      state.generatedAt = data.generatedAt || null;
      return (data.apps || []).map(function (a) { return Object.assign({ releases: [] }, a); });
    } catch (e) {
      state.error = String((e && e.message) || e);
      return [];
    }
  }

  /* القيم الحية: اختيارية تماماً. أي فشل هنا معناه إننا نكمل باللقطة. */
  async function readLive() {
    var b = brand();
    if (!b.liveData || !b.firebase || !b.firebase.projectId) return null;
    try {
      var appMod = await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js');
      var fs = await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js');
      var app = appMod.initializeApp(b.firebase);
      var db = fs.getFirestore(app);
      var snap = await fs.getDocs(fs.collection(db, 'apps'));
      var apps = [];
      snap.forEach(function (d) {
        var v = d.data() || {};
        v.id = d.id;
        v.slug = v.slug || d.id;
        apps.push(v);
      });
      return apps;
    } catch (e) {
      return null;
    }
  }

  function merge(live) {
    if (!live || !live.length) return;
    var byId = {};
    live.forEach(function (a) { byId[a.id] = a; byId[a.slug] = a; });
    var out = state.apps.map(function (a) {
      var l = byId[a.id] || byId[a.slug];
      if (!l) return a;
      var merged = Object.assign({}, a, l);
      merged.releases = a.releases || [];
      merged.fileMissing = a.fileMissing;
      if (!l.rating) merged.rating = a.rating;
      return merged;
    });
    live.forEach(function (l) {
      if (!out.some(function (a) { return a.id === l.id || a.slug === l.slug; })) out.push(l);
    });
    state.apps = sortApps(out);
    state.live = true;
  }

  /* ---------- الحالة والتحميل ---------- */
  function canDownload(app) {
    return app.status === 'live' && !!app.downloadUrl && !app.fileMissing;
  }
  function statusPill(app) {
    if (app.fileMissing) return '<span class="pill">الملف مش موجود</span>';
    if (app.status === 'live' && app.downloadUrl) return '<span class="pill">متاح</span>';
    if (app.status === 'live') return '<span class="pill">مش متاح للتحميل</span>';
    return '<span class="pill">قريب</span>';
  }

  /* ---------- كارت التطبيق ---------- */
  function card(app) {
    var iconSrc = app.iconCard || app.icon;
    var icon = iconSrc
      ? '<span class="card-icon"><img src="' + esc(iconSrc) + '" alt="" loading="lazy" decoding="async"></span>'
      : '<span class="card-icon ph">' + esc((app.nameAr || app.nameEn || '?').slice(0, 1)) + '</span>';
    var r = ratingOf(app);
    var facts = [];
    if (r) facts.push(starsHtml(r.avg, 'sm') + ' <b>' + Number(r.avg).toFixed(1) + '</b> <span>(' + r.count + ')</span>');
    else facts.push('<span class="none">لسه مفيش تقييمات</span>');
    if (app.currentVersionName) facts.push('<span>' + esc(app.currentVersionName) + '</span>');
    if (app.sizeBytes) facts.push('<span>' + mb(app.sizeBytes) + '</span>');

    return '<div class="card">' +
      '<a class="card-main" href="' + appHref(app) + '">' + icon +
        '<span><span class="card-name">' + esc(app.nameAr || app.nameEn) + '</span>' +
        '<span class="card-cat">' + esc((app.categories || []).join(' · ')) + '</span>' +
        (app.taglineAr ? '<span class="card-tag">' + esc(app.taglineAr) + '</span>' : '') + '</span>' +
      '</a>' +
      '<div class="card-facts">' + facts.join('') + '</div>' +
      (canDownload(app)
        ? '<a class="btn" href="' + esc(app.downloadUrl) + '" download>تحميل' +
          (app.sizeBytes ? ' · ' + mb(app.sizeBytes) : '') + '</a>'
        : '<span class="btn ghost" aria-disabled="true">' + (app.status === 'hidden' ? 'مخفي' : 'قريب') + '</span>') +
      '</div>';
  }

  /* ---------- البحث والتصنيفات ---------- */
  function matches(app, q) {
    if (!q) return true;
    var hay = norm([app.nameAr, app.nameEn, app.taglineAr, app.descriptionAr, (app.categories || []).join(' ')].join(' '));
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
  }
  function categoriesInUse() {
    var allowed = brand().categories || [];
    var counts = {};
    visibleApps().forEach(function (a) {
      (a.categories || []).forEach(function (c) {
        if (allowed.length && allowed.indexOf(c) === -1) return;
        counts[c] = (counts[c] || 0) + 1;
      });
    });
    return Object.keys(counts).map(function (c) { return { name: c, count: counts[c] }; });
  }
  function filtered() {
    var q = norm(state.query);
    return visibleApps().filter(function (a) {
      if (state.category && (a.categories || []).indexOf(state.category) === -1) return false;
      return matches(a, q);
    });
  }

  /* ---------- الهيرو ---------- */
  function heroApp() {
    var all = visibleApps();
    if (!all.length) return null;
    return all.slice().sort(function (a, b) {
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    })[0];
  }
  function heroHtml(app) {
    var badge = brand().ownerAr ? 'من ' + brand().ownerAr : 'من المتجر';
    var art = app.iconTransparent || app.icon || app.iconCard;
    return '<section class="hero">' +
      '<div class="hero-body">' +
        '<span class="hero-badge">' + esc(badge) + '</span>' +
        '<h1>' + esc(app.nameAr || app.nameEn) + '</h1>' +
        '<p class="lead">' + esc(app.taglineAr || '') + '</p>' +
        '<div class="hero-facts">' +
          (app.currentVersionName ? '<span>الإصدار <b>' + esc(app.currentVersionName) + '</b></span>' : '') +
          (app.sizeBytes ? '<span>الحجم <b>' + mb(app.sizeBytes) + '</b></span>' : '') +
        '</div>' +
        '<div class="hero-actions">' +
          (canDownload(app)
            ? '<a class="btn" href="' + esc(app.downloadUrl) + '" download>تحميل الآن' +
              (app.sizeBytes ? ' · ' + mb(app.sizeBytes) : '') + '</a>'
            : '') +
          '<a class="link-btn" href="' + appHref(app) + '">صفحة التطبيق</a>' +
        '</div>' +
      '</div>' +
      (art ? '<div class="hero-art"><img src="' + esc(art) + '" alt="" width="512" height="512"></div>' : '') +
      '</section>';
  }

  /* ---------- صف التطبيقات ---------- */
  function appsSection(rows) {
    return '<section class="sec" id="apps">' +
      '<div class="sec-head"><h2>' +
        (state.category ? esc(state.category) : (norm(state.query) ? 'نتايج البحث' : 'التطبيقات')) +
      '</h2>' +
      '<a class="seeall" href="#apps">عرض الكل</a></div>' +
      (rows.length
        ? '<div class="cards">' + rows.map(card).join('') + '</div>'
        : '<div class="empty">مفيش تطبيقات بالوصف ده. ' +
          '<button class="link-btn" id="clearFilters">امسح البحث</button></div>') +
      '</section>';
  }

  /* ---------- البانر ---------- */
  function promoHtml(app) {
    var shots = (app.screenshots || []).map(function (x) { return typeof x === 'string' ? x : (x && x.src); }).filter(Boolean);
    var pick = shots.slice(1, 4);
    if (!pick.length) pick = shots.slice(0, 1);
    var art = pick.map(function (src) {
      return '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async">';
    }).join('');
    return '<section class="promo" id="inside">' +
      '<div class="promo-body">' +
        '<h3>جوّه التطبيق</h3>' +
        '<p>شوف الشاشات قبل ما تنزّل: التحميل والمكتبة والتخزين.</p>' +
        '<a class="btn" href="' + appHref(app) + '#shots">شوف الصور</a>' +
      '</div>' +
      (art ? '<div class="promo-art">' + art + '</div>' : '') +
      '</section>';
  }

  /* ---------- شبكة التصنيفات ---------- */
  function catsHtml() {
    var chips = categoriesInUse();
    if (!chips.length) return '';
    var icons = { 'أدوات': ICON.tools, 'فيديو': ICON.video, 'موسيقى': ICON.music };
    var tiles = chips.slice(0, 3).map(function (c) {
      return '<button class="cat' + (state.category === c.name ? ' on' : '') + '" data-cat="' + esc(c.name) + '">' +
        (icons[c.name] || ICON.all) + '<span>' + esc(c.name) + '</span></button>';
    });
    tiles.push('<button class="cat' + (state.category ? '' : ' on') + '" data-cat="">' + ICON.all + '<span>الكل</span></button>');
    return '<section class="sec" id="categories">' +
      '<div class="sec-head"><h2>التصنيفات</h2>' +
      '<a class="seeall" href="#apps">عرض الكل</a></div>' +
      '<div class="cats">' + tiles.join('') + '</div></section>';
  }

  /* ---------- الشرائح ---------- */
  function chipsHtml() {
    var chips = categoriesInUse();
    if (!chips.length) return '';
    var multi = visibleApps().length > 1;
    return '<button class="chip' + (state.category ? '' : ' on') + '" data-cat="">الكل</button>' +
      chips.map(function (c) {
        return '<button class="chip' + (state.category === c.name ? ' on' : '') + '" data-cat="' + esc(c.name) + '">' +
          esc(c.name) + (multi ? ' <span class="n">' + c.count + '</span>' : '') + '</button>';
      }).join('');
  }

  /* ---------- الحالة الفاضية ---------- */
  function emptyHome() {
    var b = brand();
    return '<section class="hero" style="grid-template-columns:1fr">' +
      '<div class="hero-body"><span class="hero-badge">لسه فاضي</span>' +
      '<h1>' + esc(b.nameAr || 'المتجر') + '</h1>' +
      '<p class="lead">المتجر جاهز، وأول تطبيق بيظهر هنا أول ما ينزل.</p></div></section>';
  }

  /* ---------- الصفحة الرئيسية ---------- */
  function paintChips() {
    var box = document.getElementById('chips');
    var btn = document.getElementById('filterBtn');
    if (!box) return;
    var html = chipsHtml();
    if (!html) { box.hidden = true; if (btn) btn.hidden = true; return; }
    box.innerHTML = html;
    box.hidden = !state.filtersOpen;
    if (btn) btn.setAttribute('aria-expanded', state.filtersOpen ? 'true' : 'false');
  }

  function paintList() {
    var host = document.getElementById('appsHost');
    if (!host) return;
    host.innerHTML = appsSection(filtered());
    paintChips();
    bindList();
  }

  function bindList() {
    var clear = document.getElementById('clearFilters');
    if (clear) clear.addEventListener('click', function () {
      state.query = ''; state.category = '';
      var s = document.getElementById('q'); if (s) s.value = '';
      paintList();
    });
  }

  function mountHome(root) {
    var all = visibleApps();
    if (!all.length) { root.innerHTML = emptyHome(); paintTabs('home', null); return; }
    var top = heroApp();
    root.innerHTML =
      heroHtml(top) +
      '<div id="appsHost"></div>' +
      promoHtml(top) +
      catsHtml() +
      (state.generatedAt ? '<p class="foot" style="border:0;margin-top:26px">آخر تحديث للكتالوج ' + dateAr(state.generatedAt) + '</p>' : '');
    paintList();
    paintTabs('home', top);
  }

  /* ---------- التابات والتنقّل ---------- */
  function paintTabs(kind, app) {
    var bar = document.getElementById('tabbar');
    var nav = document.getElementById('headNav');
    var appName = app ? (app.nameAr || app.nameEn) : 'التطبيق';
    var appHrefNow = app ? appHref(app) : 'index.html';
    var tabs = [
      { key: 'home', label: 'الرئيسية', href: 'index.html', icon: ICON.home },
      { key: 'apps', label: 'التطبيقات', href: 'index.html#apps', icon: ICON.grid },
      { key: 'app', label: appName, href: appHrefNow, icon: ICON.app }
    ];
    if (bar) {
      bar.innerHTML = '<div class="in">' + tabs.map(function (t) {
        var on = t.key === kind;
        return '<a class="tab' + (on ? ' on' : '') + '" href="' + t.href + '"' +
          (on ? ' aria-current="page"' : '') + '>' + t.icon +
          '<span>' + esc(t.label) + '</span>' +
          (on ? '<span class="dot"></span>' : '') + '</a>';
      }).join('') + '</div>';
    }
    if (nav) {
      nav.innerHTML = tabs.map(function (t) {
        var on = t.key === kind;
        return '<a class="' + (on ? 'on' : '') + '" href="' + t.href + '"' +
          (on ? ' aria-current="page"' : '') + '>' + esc(t.label) + '</a>';
      }).join('');
    }
  }

  /* ---------- صفحة التطبيق ---------- */
  function shotsHtml(app) {
    var list = (app.screenshots || []).map(function (s) {
      return typeof s === 'string' ? { src: s } : s;
    }).filter(function (s) { return s && s.src; });
    if (!list.length) return '';
    return '<section class="block shots-block" id="shots"><h2>صور من التطبيق</h2>' +
      '<div class="shots" aria-label="صور من التطبيق">' +
      list.map(function (s, i) {
        return '<img src="' + esc(s.src) + '" alt="' + esc(s.alt || '') + '"' +
          (s.w && s.h ? ' width="' + esc(s.w) + '" height="' + esc(s.h) + '"' : '') +
          (i === 0 ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"') +
          ' decoding="async">';
      }).join('') +
      '</div>' +
      (list.length > 1
        ? '<div class="shot-dots">' + list.map(function (_, i) {
            return '<span class="dot' + (i === 0 ? ' on' : '') + '"></span>';
          }).join('') + '</div>'
        : '') +
      '</section>';
  }

  function releaseRows(app) {
    var rows = (app.releases || []).slice().sort(function (a, b) { return (b.versionCode || 0) - (a.versionCode || 0); });
    if (!rows.length) return '';
    return '<section class="block"><h2>سجل الإصدارات</h2>' +
      '<table class="rel"><thead><tr><th>الإصدار</th><th>بناء</th><th>الحجم</th><th>التاريخ</th><th>ملاحظات</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        var dl = r.downloadUrl && !r.fileMissing
          ? '<a class="link-btn" href="' + esc(r.downloadUrl) + '" download>تحميل</a>'
          : '<span class="dim">الملف مش محفوظ</span>';
        return '<tr><td class="v">' + esc(r.versionName || '') + '</td>' +
          '<td>' + (r.versionCode == null ? '' : esc(r.versionCode)) + '</td>' +
          '<td>' + (r.sizeBytes ? mb(r.sizeBytes) : '') + '</td>' +
          '<td>' + dateAr(r.publishedAt) + '</td>' +
          '<td>' + esc(r.notesAr || '') + '</td>' +
          '<td>' + dl + '</td></tr>';
      }).join('') + '</tbody></table></section>';
  }

  function mountApp(root, slug) {
    var app = state.apps.filter(function (a) { return a.slug === slug || a.id === slug; })[0];
    if (!app) {
      root.innerHTML = '<a class="back" href="index.html">' + ICON.arrow + ' رجوع للمتجر</a>' +
        '<div class="empty">التطبيق ده مش موجود في المتجر. <a class="link-btn" href="index.html">ارجع للرئيسية</a>.</div>';
      return;
    }
    document.title = (app.nameAr || app.nameEn) + ' — ' + (brand().nameAr || '');
    var dl = canDownload(app);
    var facts = [];
    if (app.currentVersionName) facts.push('<span>الإصدار <b>' + esc(app.currentVersionName) + '</b></span>');
    if (app.currentVersionCode != null) facts.push('<span>بناء <b>' + esc(app.currentVersionCode) + '</b></span>');
    if (app.sizeBytes) facts.push('<span>الحجم <b>' + mb(app.sizeBytes) + '</b></span>');
    if (app.minAndroid) facts.push('<span>أندرويد <b>' + esc(app.minAndroid) + '+</b></span>');
    if (app.updatedAt) facts.push('<span>آخر تحديث <b>' + dateAr(app.updatedAt) + '</b></span>');
    var r = ratingOf(app);

    root.innerHTML =
      '<a class="back" href="index.html">' + ICON.arrow + ' رجوع للمتجر</a>' +
      '<section class="app-top">' +
        (app.icon
          ? '<span class="icon"><img src="' + esc(app.icon) + '" alt=""></span>'
          : '<span class="icon ph">' + esc((app.nameAr || app.nameEn || '?').slice(0, 1)) + '</span>') +
        '<div><h1>' + esc(app.nameAr || app.nameEn) + '</h1>' +
          '<div class="tag">' + esc(app.taglineAr || '') + '</div>' +
          '<div class="none">' + (r
            ? starsHtml(r.avg) + ' <b>' + Number(r.avg).toFixed(1) + '</b> <span class="dim">(' + r.count + ' تقييم)</span>'
            : 'لسه مفيش تقييمات') + '</div>' +
        '</div>' +
      '</section>' +
      (dl
        ? '<a class="btn block" href="' + esc(app.downloadUrl) + '" download>تحميل ' +
          esc(app.nameAr || app.nameEn) + (app.sizeBytes ? ' · ' + mb(app.sizeBytes) : '') + '</a>'
        : '<span class="btn ghost block" aria-disabled="true">التحميل مش متاح دلوقتي</span>') +
      '<div class="facts">' + facts.join('') + '</div>' +
      (app.fileMissing
        ? '<p class="notice" style="margin-top:14px">الإصدار الأخير مش معاه ملف APK، فمفيش زرار تحميل لحد ما ينزل ملف.</p>'
        : (app.status === 'live' && !app.downloadUrl
          ? '<p class="notice" style="margin-top:14px">مفيش ملف منشور للتطبيق ده لحد دلوقتي.</p>'
          : '')) +
      (app.descriptionAr ? '<section class="block"><h2>عن التطبيق</h2><p class="desc">' + esc(app.descriptionAr) + '</p></section>' : '') +
      shotsHtml(app) +
      '<section class="block" id="ratings"><h2>التقييمات</h2><div id="ratingsBox">' + ratingsShell(app) + '</div></section>' +
      releaseRows(app) +
      (app.platform === 'android' && dl
        ? '<section class="block"><h2>التثبيت</h2><p class="desc">نزّل الملف، افتحه من الإشعار أو من مجلد التنزيلات، ولو ظهرت رسالة حظر فعّل «السماح من هذا المصدر» وارجع اضغط تثبيت.</p></section>'
        : '');

    paintTabs('app', app);
    mountShots(root);
    mountRatings(app);
    if (location.hash === '#shots') {
      var s = document.getElementById('shots');
      if (s) s.scrollIntoView({ block: 'start' });
    }
  }

  /* ---------- معرض الصور ---------- */
  function mountShots(root) {
    var track = root.querySelector('.shots');
    if (!track) return;
    var dots = root.querySelector('.shot-dots');
    var imgs = [].slice.call(track.querySelectorAll('img'));
    if (!dots || imgs.length < 2) return;
    var spans = [].slice.call(dots.children);
    var active = -1;
    function paint(i) {
      if (i === active) return;
      active = i;
      spans.forEach(function (d, k) { d.className = 'dot' + (k === i ? ' on' : ''); });
    }
    function measure() {
      var box = track.getBoundingClientRect();
      var mid = box.left + box.width / 2;
      var best = 0, bestD = Infinity;
      imgs.forEach(function (im, i) {
        var rr = im.getBoundingClientRect();
        var d = Math.abs((rr.left + rr.width / 2) - mid);
        if (d < bestD) { bestD = d; best = i; }
      });
      paint(best);
    }
    var queued = false;
    track.addEventListener('scroll', function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; measure(); });
    }, { passive: true });
    window.addEventListener('resize', measure);
    measure();
  }

  /* ---------- التقييمات ---------- */
  function fb() { return brand().firebase || {}; }
  function configured() { return !!(fb().projectId && fb().apiKey); }

  function ratingsShell(app) {
    if (!configured()) {
      return '<div class="notice"><b>لسه مفيش تقييمات للتطبيق ده.</b> أول ما حد يقيّمه هتظهر هنا. مفيش أرقام على المتجر مش جاية من تقييم حقيقي.</div>';
    }
    return '<p class="status" id="rateLoading">بيحمّل التقييمات…</p>';
  }

  async function mountRatings(app) {
    if (!configured()) return;
    var box = document.getElementById('ratingsBox');
    if (!box) return;
    var mods;
    try {
      mods = await Promise.all([
        import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js'),
        import('https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js')
      ]);
    } catch (e) {
      box.innerHTML = '<div class="notice">التقييمات مش قادرة تحمّل مكتبة فايربيز. اتأكد من الشبكة.</div>';
      return;
    }
    var appMod = mods[0], fs = mods[1], authMod = mods[2];
    var fbApp, db, auth;
    try {
      fbApp = appMod.initializeApp(fb());
      db = fs.getFirestore(fbApp);
      auth = authMod.getAuth(fbApp);
    } catch (e) {
      box.innerHTML = '<div class="notice">التقييمات مش قادرة تتصل بفايربيز.</div>';
      return;
    }

    var col = fs.collection(db, 'apps', app.id, 'ratings');
    var rows = [];
    try {
      var snap = await fs.getDocs(fs.query(col, fs.limit(300)));
      snap.forEach(function (d) { var v = d.data() || {}; v.uid = d.id; rows.push(v); });
    } catch (e) {
      box.innerHTML = '<div class="notice">قراءة التقييمات فشلت: ' + esc(e.code || e.message) + '</div>';
      return;
    }
    paint();

    function stats() {
      var dist = [0, 0, 0, 0, 0], sum = 0;
      rows.forEach(function (row) {
        var s = Math.round(Number(row.stars) || 0);
        if (s >= 1 && s <= 5) { dist[s - 1]++; sum += s; }
      });
      var count = dist.reduce(function (a, b) { return a + b; }, 0);
      return { dist: dist, count: count, avg: count ? sum / count : 0 };
    }

    function paint() {
      var s = stats();
      var distHtml = [5, 4, 3, 2, 1].map(function (n) {
        var c = s.dist[n - 1];
        var pct = s.count ? (c / s.count * 100) : 0;
        return '<div class="dist-row"><span class="n">' + n + '</span>' +
          '<span class="bar"><i style="width:' + pct.toFixed(1) + '%"></i></span>' +
          '<span class="dim">' + c + '</span></div>';
      }).join('');

      var summary = s.count
        ? '<div class="rate-summary"><div class="big">' + s.avg.toFixed(1) + '</div>' +
          '<div>' + starsHtml(s.avg) + '<div class="dim">' + s.count + ' تقييم</div></div>' +
          '<div class="dist">' + distHtml + '</div></div>'
        : '<p class="dim">مفيش تقييمات لسه. كن أول واحد يقيّم.</p>';

      var reviews = rows.filter(function (row) { return (row.review || '').trim(); })
        .sort(function (a, b) { return String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')); })
        .slice(0, 10)
        .map(function (row) {
          return '<div class="review"><div class="rhead">' + starsHtml(Number(row.stars) || 0, 'sm') +
            '<b>' + esc(row.name || 'مستخدم') + '</b>' +
            '<span class="dim">' + dateAr(row.updatedAt) + '</span></div>' +
            '<p>' + esc(row.review) + '</p></div>';
        }).join('');

      box.innerHTML = summary +
        '<div class="rate-form" id="rateForm">' +
          '<div class="pick" id="pickStars" role="group" aria-label="اختار عدد النجوم">' +
            [1, 2, 3, 4, 5].map(function (n) {
              return '<button type="button" class="star" data-n="' + n + '" aria-label="' + n + ' من 5">★</button>';
            }).join('') +
          '</div>' +
          '<textarea class="field-area" id="reviewText" maxlength="300" placeholder="اكتب رأيك في التطبيق (اختياري)"></textarea>' +
          '<div class="row"><button class="btn" id="submitRate">قيّم التطبيق</button>' +
          '<span class="status" id="rateStatus"></span></div>' +
        '</div>' +
        (reviews ? '<div class="reviews">' + reviews + '</div>' : '');

      var picked = 0;
      var pick = document.getElementById('pickStars');
      pick.addEventListener('click', function (ev) {
        var t = ev.target.closest('.star'); if (!t) return;
        picked = Number(t.getAttribute('data-n'));
        Array.prototype.forEach.call(pick.children, function (b) {
          b.classList.toggle('on', Number(b.getAttribute('data-n')) <= picked);
        });
      });

      document.getElementById('submitRate').addEventListener('click', async function () {
        var st = document.getElementById('rateStatus');
        if (!picked) { st.textContent = 'اختار عدد النجوم الأول.'; st.className = 'status err'; return; }
        st.textContent = 'بيتحفظ…'; st.className = 'status';
        try {
          var user = auth.currentUser;
          if (!user) {
            var prov = new authMod.GoogleAuthProvider();
            var res = await authMod.signInWithPopup(auth, prov);
            user = res.user;
          }
          var review = document.getElementById('reviewText').value.trim().slice(0, 300);
          await fs.setDoc(fs.doc(db, 'apps', app.id, 'ratings', user.uid), {
            stars: picked,
            review: review,
            name: user.displayName || '',
            updatedAt: new Date().toISOString()
          }, { merge: true });
          st.textContent = 'اتحفظ تقييمك. شكراً.';
          st.className = 'status ok';
          var mine = rows.filter(function (row) { return row.uid === user.uid; })[0];
          if (mine) { mine.stars = picked; mine.review = review; }
          else rows.push({ uid: user.uid, stars: picked, review: review, name: user.displayName || '', updatedAt: new Date().toISOString() });
          paint();
        } catch (e) {
          st.textContent = 'ماحصلش الحفظ: ' + (e.code || e.message);
          st.className = 'status err';
        }
      });
    }
  }

  /* ---------- الإقلاع ---------- */
  async function boot(kind, slug) {
    var root = document.getElementById('root');
    if (root) root.innerHTML = '<div class="skel" style="height:170px;margin-bottom:14px"></div><div class="skel" style="height:120px"></div>';
    state.apps = sortApps(await readSnapshot());
    var live = await readLive();
    merge(live);

    if (kind === 'app') { mountApp(root, slug); return; }

    mountHome(root);

    var q = document.getElementById('q');
    if (q) {
      q.addEventListener('input', function () { state.query = q.value; paintList(); });
      q.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { q.value = ''; state.query = ''; paintList(); }
      });
    }
    var fbtn = document.getElementById('filterBtn');
    if (fbtn) fbtn.addEventListener('click', function () {
      state.filtersOpen = !state.filtersOpen;
      paintChips();
    });
    document.addEventListener('click', function (e) {
      var chip = e.target.closest && e.target.closest('.chip');
      var cat = e.target.closest && e.target.closest('.cat');
      var t = chip || cat;
      if (!t) return;
      state.category = t.getAttribute('data-cat') || '';
      if (cat) {
        state.filtersOpen = false;
        var host = document.getElementById('apps');
        if (host) host.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
      paintList();
      var cats = document.querySelectorAll('.cat');
      Array.prototype.forEach.call(cats, function (b) {
        b.classList.toggle('on', b.getAttribute('data-cat') === state.category);
      });
    });
  }

  window.Store = {
    boot: boot,
    state: state,
    home: function () { mountHome(document.getElementById('root')); },
    app: function (slug) { mountApp(document.getElementById('root'), slug); }
  };
})();
