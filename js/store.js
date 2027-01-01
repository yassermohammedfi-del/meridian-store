/* =========================================================================
   منطق المتجر: يقرا اللقطة الثابتة ويرندر منها، وبعدين بياخد القيم الحية من
   Firestore لو متاحة. لو فايربيز وقع، الصفحة بتفضل شغالة من اللقطة.
   مفيش أي كتابة هنا غير التقييمات، ومفيش أي توكن في المتصفح.
   ========================================================================= */
(function () {
  var SNAPSHOT = 'data/catalog.json';
  var state = { apps: [], live: false, generatedAt: null, error: null, query: '', category: '' };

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
  function ratingLine(app) {
    var r = ratingOf(app);
    if (!r) return '';
    return '<span class="rate-inline">' + starsHtml(r.avg, 'sm') +
      '<b>' + Number(r.avg).toFixed(1) + '</b>' +
      '<span class="dim">(' + r.count + ')</span></span>';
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
      /* الإصدارات مش بتتجاب من المتصفح: GitHub محدود بـ60 طلب في الساعة
         من غير توكن، والـAction هو اللي بيقراها ويكتبها في اللقطة. */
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
      /* الإصدارات والتقييم المحسوب وعلامة الملف الناقص بتيجي من اللقطة */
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

  /* ---------- الكارت ---------- */
  function statusBadge(app) {
    if (app.fileMissing) return '<span class="badge warn">الملف مش موجود</span>';
    if (app.status === 'hidden') return '';
    if (app.status === 'live') {
      return app.downloadUrl
        ? '<span class="badge live">متاح</span>'
        : '<span class="badge warn">مش متاح للتحميل</span>';
    }
    return '<span class="badge soon">قريب</span>';
  }

  function card(app) {
    /* الكارت ليه أيقونته: الرسم جوه المربع أكبر عشان 62px تفضل واضحة */
    var iconSrc = app.iconCard || app.icon;
    var icon = iconSrc
      ? '<img class="icon" src="' + esc(iconSrc) + '" alt="" loading="lazy">'
      : '<span class="icon ph">' + esc((app.nameAr || app.nameEn || '?').slice(0, 1)) + '</span>';
    var v = app.currentVersionName ? 'إصدار ' + esc(app.currentVersionName) : '';
    return '<a class="card" href="app.html?app=' + encodeURIComponent(app.slug) + '">' +
      '<div class="head">' + icon +
        '<div><h3>' + esc(app.nameAr || app.nameEn) + '</h3>' +
        '<div class="tag">' + esc(app.taglineAr || '') + '</div></div>' +
      '</div>' +
      '<div class="meta">' + statusBadge(app) + ratingLine(app) +
      (v ? '<span>' + v + '</span>' : '') +
      (app.sizeBytes ? '<span>' + mb(app.sizeBytes) + '</span>' : '') + '</div>' +
      '</a>';
  }

  /* ---------- البحث والتصنيفات ---------- */
  function matches(app, q) {
    if (!q) return true;
    var hay = norm([app.nameAr, app.nameEn, app.taglineAr, app.descriptionAr, (app.categories || []).join(' ')].join(' '));
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
  }
  function categoriesInUse() {
    var b = brand();
    var allowed = b.categories || [];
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

  /* ---------- الحالة الفاضية ---------- */
  function shelfIllu() {
    return '' +
      '<svg class="shelf-illu" viewBox="0 0 520 240" role="img" aria-label="أماكن فاضية جاهزة للتطبيقات">' +
      '<defs><linearGradient id="shg" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#FFFEFA"/><stop offset="1" stop-color="#F4E9D6"/></linearGradient></defs>' +
      '<rect x="64" y="48" width="108" height="108" rx="28" fill="url(#shg)" stroke="rgba(34,48,60,.12)"/>' +
      '<rect x="206" y="48" width="108" height="108" rx="28" fill="url(#shg)" stroke="rgba(34,48,60,.12)"/>' +
      '<rect x="348" y="48" width="108" height="108" rx="28" fill="url(#shg)" stroke="rgba(34,48,60,.12)"/>' +
      '<circle cx="118" cy="102" r="14" fill="#E2F0FA"/><circle cx="260" cy="102" r="14" fill="#E2F0FA"/>' +
      '<circle cx="402" cy="102" r="14" fill="#E2F0FA"/>' +
      '<rect x="30" y="164" width="460" height="18" rx="9" fill="#E9DCC6"/>' +
      '<rect x="30" y="164" width="460" height="6" rx="3" fill="#F3E8D6"/>' +
      '<rect x="30" y="182" width="460" height="5" rx="2.5" fill="rgba(34,48,60,.10)"/>' +
      '</svg>';
  }

  function emptyHome() {
    var b = brand();
    return '<section class="shelf">' + shelfIllu() +
      '<h1>' + esc(b.taglineAr || 'تطبيقاتنا على رف واحد') + '</h1>' +
      '<p class="lead">المتجر فاضي دلوقتي، وجاهز. أول تطبيق بيظهر هنا أول ما ينزل.</p>' +
      '</section>';
  }

  /* ---------- الصفحة الرئيسية ---------- */
  function renderList() {
    var box = document.getElementById('list');
    if (!box) return;
    var rows = filtered();
    var all = visibleApps();
    var chips = categoriesInUse();

    if (!all.length) { box.innerHTML = ''; return; }

    var head = '<div class="list-head"><h2>' +
      (state.category ? esc(state.category) : (norm(state.query) ? 'نتايج البحث' : 'كل التطبيقات')) +
      '</h2><span class="dim">' + rows.length + ' تطبيق</span></div>';

    var chipRow = chips.length
      ? '<div class="chips">' +
        '<button class="chip' + (state.category ? '' : ' on') + '" data-cat="">الكل</button>' +
        chips.map(function (c) {
          return '<button class="chip' + (state.category === c.name ? ' on' : '') + '" data-cat="' + esc(c.name) + '">' +
            esc(c.name) + ' <span class="dim">' + c.count + '</span></button>';
        }).join('') + '</div>'
      : '';

    box.innerHTML = chipRow + head +
      (rows.length
        ? '<div class="grid">' + rows.map(card).join('') + '</div>'
        : '<div class="empty">مفيش تطبيقات بالوصف ده. <button class="linkbtn" id="clearFilters">امسح البحث</button></div>');

    var clear = document.getElementById('clearFilters');
    if (clear) clear.addEventListener('click', function () {
      state.query = ''; state.category = '';
      var s = document.getElementById('q'); if (s) s.value = '';
      renderList();
    });
  }

  function mountHome(root) {
    var all = visibleApps();
    if (!all.length) { root.innerHTML = emptyHome(); return; }

    var featured = all.slice().sort(function (a, b) {
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    }).slice(0, 6);

    root.innerHTML =
      '<section class="hero"><h1>' + esc(brand().taglineAr || 'كل تطبيقاتنا في مكان واحد') + '</h1>' +
      '<p>تطبيقات ' + esc(brand().ownerAr || '') + '، صفحة لكل تطبيق، وكل إصدار بتاريخه. التحميل مباشر من غير متجر.</p></section>' +
      (featured.length && featured.length < all.length
        ? '<section class="row-sec"><div class="list-head"><h2>أحدث التطبيقات</h2></div>' +
          '<div class="hrow">' + featured.map(card).join('') + '</div></section>'
        : '') +
      '<section id="list"></section>' +
      (state.generatedAt ? '<p class="note">آخر تحديث ' + dateAr(state.generatedAt) + '</p>' : '');

    renderList();
  }

  /* ---------- صفحة التطبيق ---------- */
  function actionsHtml(app, canDownload) {
    var btns = '';
    if (canDownload) {
      btns += '<a class="btn" href="' + esc(app.downloadUrl) + '" download>تحميل ' + esc(app.nameAr || app.nameEn) + '</a>';
    }
    if (app.pageUrl) btns += '<a class="btn ghost" href="' + esc(app.pageUrl) + '">الصفحة الأصلية</a>';
    return btns ? '<div class="actions">' + btns + '</div>' : '';
  }

  function releaseRows(app) {
    var rows = (app.releases || []).slice().sort(function (a, b) { return (b.versionCode || 0) - (a.versionCode || 0); });
    if (!rows.length) return '<div class="empty">مفيش إصدارات متسجّلة لسه.</div>';
    return '<table class="rel"><thead><tr><th>الإصدار</th><th>بناء</th><th>الحجم</th><th>التاريخ</th><th>ملاحظات</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        var dl = r.downloadUrl && !r.fileMissing
          ? '<a class="btn ghost" href="' + esc(r.downloadUrl) + '" download>تحميل</a>'
          : '<span class="note">الملف مش محفوظ</span>';
        return '<tr><td class="v">' + esc(r.versionName || '') + '</td>' +
          '<td>' + (r.versionCode == null ? '' : esc(r.versionCode)) + '</td>' +
          '<td>' + (r.sizeBytes ? mb(r.sizeBytes) : '') + '</td>' +
          '<td>' + dateAr(r.publishedAt) + '</td>' +
          '<td>' + esc(r.notesAr || '') + '</td>' +
          '<td>' + dl + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  function mountApp(root, slug) {
    var app = state.apps.filter(function (a) { return a.slug === slug || a.id === slug; })[0];
    if (!app) {
      root.innerHTML = '<div class="empty">التطبيق ده مش موجود. <a href="index.html">ارجع للمتجر</a>.</div>';
      return;
    }
    document.title = (app.nameAr || app.nameEn) + ' — ' + (brand().nameAr || '');
    var canDownload = app.status === 'live' && app.downloadUrl && !app.fileMissing;
    var shots = (app.screenshots || []).length
      ? '<section class="block"><h2>صور من التطبيق</h2><div class="shots">' +
        app.screenshots.map(function (s) { return '<img src="' + esc(s) + '" alt="" loading="lazy">'; }).join('') +
        '</div></section>'
      : '';
    var install = app.platform === 'android' && canDownload
      ? '<section class="block"><h2>التثبيت</h2><p class="desc">نزّل الملف، افتحه من الإشعار أو من مجلد التنزيلات، ولو ظهرت رسالة حظر فعّل «السماح من هذا المصدر» وارجع اضغط تثبيت.</p></section>'
      : '';
    var r = ratingOf(app);

    root.innerHTML =
      '<div class="app-head">' +
        (app.icon
          ? '<img class="icon" src="' + esc(app.icon) + '" alt="">'
          : '<span class="icon ph">' + esc((app.nameAr || app.nameEn || '?').slice(0, 1)) + '</span>') +
        '<div><h1>' + esc(app.nameAr || app.nameEn) + '</h1>' +
        '<div class="tag">' + esc(app.taglineAr || '') + '</div>' +
        '<div class="head-rate">' + (r
          ? starsHtml(r.avg) + '<b>' + Number(r.avg).toFixed(1) + '</b><span class="dim">(' + r.count + ' تقييم)</span>'
          : '<span class="dim">مفيش تقييمات لسه</span>') + '</div>' +
        '<div style="margin-top:8px">' + statusBadge(app) + '</div></div>' +
      '</div>' +
      actionsHtml(app, canDownload) +
      (app.fileMissing
        ? '<p class="note">الإصدار الأخير مش معاه ملف APK، فمفيش زرار تحميل لحد ما ينزل ملف على الـRelease.</p>'
        : (app.status === 'live' && !app.downloadUrl
          ? '<p class="note">مفيش إصدار منشور على GitHub للتطبيق ده لحد دلوقتي، فمفيش ملف تتحمّله.</p>'
          : '')) +
      '<div class="meta-row">' +
        (app.currentVersionName ? '<span>الإصدار ' + esc(app.currentVersionName) + '</span>' : '') +
        (app.currentVersionCode != null ? '<span>بناء ' + esc(app.currentVersionCode) + '</span>' : '') +
        (app.sizeBytes ? '<span>' + mb(app.sizeBytes) + '</span>' : '') +
        (app.updatedAt ? '<span>آخر تحديث ' + dateAr(app.updatedAt) + '</span>' : '') +
        (app.minAndroid ? '<span>أندرويد ' + esc(app.minAndroid) + ' وأحدث</span>' : '') +
      '</div>' +
      (app.descriptionAr ? '<section class="block"><h2>عن التطبيق</h2><p class="desc">' + esc(app.descriptionAr) + '</p></section>' : '') +
      shots +
      '<section class="block" id="ratings"><h2>التقييمات</h2><div id="ratingsBox">' + ratingsShell() + '</div></section>' +
      ((app.releases && app.releases.length) ? '<section class="block"><h2>سجل الإصدارات</h2>' + releaseRows(app) + '</section>' : '') +
      install;

    mountRatings(app);
  }

  /* ---------- التقييمات ---------- */
  /* التقييم بيتكتب في فايربيز بجلسة مجهولة: مفيش تسجيل دخول، ومفيش إيميل،
     وكل متصفح له تقييم واحد بيعدّله وقت ما يحب. القواعد على السيرفر هي اللي
     بترفض الروابط والكلام الطويل، مش الصفحة. */
  function fb() { return brand().firebase || {}; }
  function configured() { return !!(fb().projectId && fb().apiKey); }

  var REVIEW_MAX = 300;
  var NAME_MAX = 24;
  var LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|info|xyz|link|ly|me|io|co|app|shop|site|online|tv|to)\b)/i;
  function hasLink(s) { return LINK_RE.test(String(s || '')); }

  function ratingsShell() {
    if (!configured()) {
      return '<div class="notice"><b>التقييمات لسه مش متاحة.</b> ' +
        'التطبيق شغال عادي وزرار التحميل زي ما هو.</div>';
    }
    return '<p class="status wait" id="rateLoading">بيحمّل التقييمات…</p>';
  }

  function within(promise, ms) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error('timeout')); }, ms);
      promise.then(function (v) { clearTimeout(t); resolve(v); },
                   function (e) { clearTimeout(t); reject(e); });
    });
  }

  function reasonOf(err) {
    var s = String((err && (err.code || err.message)) || '');
    if (s.indexOf('timeout') >= 0) return 'السيرفر ماردّش في الوقت.';
    if (s.indexOf('unavailable') >= 0) return 'مفيش اتصال بالسيرفر.';
    if (s.indexOf('resource-exhausted') >= 0) return 'التقييمات وصلت حدّها النهارده، وهترجع بكرة.';
    if (s.indexOf('permission-denied') >= 0) return 'السيرفر رفض العملية.';
    if (s.indexOf('unauthenticated') >= 0) return 'مش قادر أفتح جلسة للتقييم.';
    if (s.indexOf('app-check') >= 0 || s.indexOf('failed-precondition') >= 0) return 'التحقق من المتصفح فشل.';
    return s || 'حاجة مش معروفة';
  }

  function offlineNotice(why, retry) {
    return '<div class="notice"><b>التقييمات مش متاحة دلوقتي.</b> ' +
      'التطبيق وصفحته شغالين عادي، وده مش بيأثر على التحميل. ' +
      (why ? '<span class="dim">(' + esc(why) + ')</span> ' : '') +
      (retry ? '<button class="btn ghost" id="rateRetry" type="button">جرّب تاني</button>' : '') +
      '</div>';
  }

  async function mountRatings(app) {
    if (!configured()) return;
    var box = document.getElementById('ratingsBox');
    if (!box) return;

    var mods;
    try {
      mods = await within(Promise.all([
        import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js'),
        import('https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js')
      ]), 12000);
    } catch (e) {
      box.innerHTML = offlineNotice('مكتبة التقييمات مش راضية تحمّل.', true);
      return;
    }
    var appMod = mods[0], fs = mods[1], authMod = mods[2];
    var fbApp, db, auth;
    try {
      fbApp = appMod.initializeApp(fb());
      db = fs.getFirestore(fbApp);
      auth = authMod.getAuth(fbApp);
    } catch (e) {
      box.innerHTML = offlineNotice(reasonOf(e), true);
      return;
    }

    /* App Check: توكن بيقول للسيرفر إن الطلب جاي من متصفح حقيقي على الدومين ده.
       لو الحماية مفعّلة والتوكن مش بيتولد، القراءة هتفضل شغالة والكتابة بس هي اللي تترفض. */
    if (brand().appCheckSiteKey) {
      try {
        var acMod = await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-check.js');
        acMod.initializeAppCheck(fbApp, {
          provider: new acMod.ReCaptchaV3Provider(brand().appCheckSiteKey),
          isTokenAutoRefreshEnabled: true
        });
      } catch (e) { /* مش بنوقف الصفحة عشانها */ }
    }

    var col = fs.collection(db, 'apps', app.id, 'ratings');
    var rows = [];

    box.innerHTML = '<p class="status wait">بيحمّل التقييمات…</p>';
    var snap;
    try {
      snap = await within(fs.getDocs(fs.query(col, fs.limit(300))), 8000);
    } catch (e) {
      box.innerHTML = offlineNotice(reasonOf(e), true);
      var rb = document.getElementById('rateRetry');
      if (rb) rb.addEventListener('click', function () { mountRatings(app); });
      return;
    }
    snap.forEach(function (d) { var v = d.data() || {}; v.uid = d.id; rows.push(v); });
    paint();

    function stats() {
      var dist = [0, 0, 0, 0, 0], sum = 0;
      rows.forEach(function (r) {
        var s = Math.round(Number(r.stars) || 0);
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

      var reviews = rows.filter(function (r) { return (r.review || '').trim(); })
        .sort(function (a, b) { return String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')); })
        .slice(0, 10)
        .map(function (r) {
          return '<div class="review"><div class="rhead">' + starsHtml(Number(r.stars) || 0, 'sm') +
            '<b>' + esc(r.name || 'مستخدم') + '</b>' +
            '<span class="dim">' + dateAr(r.updatedAt) + '</span></div>' +
            '<p>' + esc(r.review) + '</p></div>';
        }).join('');

      box.innerHTML = summary +
        '<div class="rate-form" id="rateForm">' +
          '<div class="pick" id="pickStars" role="group" aria-label="اختار عدد النجوم">' +
            [1, 2, 3, 4, 5].map(function (n) {
              return '<button type="button" class="star" data-n="' + n + '" aria-label="' + n + ' من 5">★</button>';
            }).join('') +
          '</div>' +
          '<input class="field" id="rateName" maxlength="' + NAME_MAX + '" placeholder="اسمك (اختياري)">' +
          '<textarea class="field" id="reviewText" maxlength="' + REVIEW_MAX + '" placeholder="اكتب رأيك في التطبيق (اختياري)"></textarea>' +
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
        var name = (document.getElementById('rateName').value || '').trim().slice(0, NAME_MAX);
        var review = (document.getElementById('reviewText').value || '').trim().slice(0, REVIEW_MAX);
        if (!picked) { st.textContent = 'اختار عدد النجوم الأول.'; st.className = 'status err'; return; }
        if (hasLink(review) || hasLink(name)) {
          st.textContent = 'شيل أي لينك من الكلام، اللينكات مش مسموحة في التقييمات.';
          st.className = 'status err';
          return;
        }
        var last = 0;
        try { last = Number(localStorage.getItem('marsa:lastRate') || 0); } catch (e) {}
        if (last && (Date.now() - last) < 20000) {
          st.textContent = 'استنى شوية قبل ما تقيّم تاني.';
          st.className = 'status err';
          return;
        }
        st.textContent = 'بيتحفظ…'; st.className = 'status wait';
        try {
          if (!auth.currentUser) await within(authMod.signInAnonymously(auth), 12000);
          var user = auth.currentUser;
          if (!user) throw new Error('unauthenticated');
          await within(fs.setDoc(fs.doc(db, 'apps', app.id, 'ratings', user.uid), {
            stars: picked,
            review: review,
            name: name,
            updatedAt: new Date().toISOString()
          }, { merge: true }), 12000);
          try { localStorage.setItem('marsa:lastRate', String(Date.now())); } catch (e) {}
          st.textContent = 'اتحفظ تقييمك. شكراً.';
          st.className = 'status ok';
          var mine = rows.filter(function (r) { return r.uid === user.uid; })[0];
          if (mine) { mine.stars = picked; mine.review = review; mine.name = name; mine.updatedAt = new Date().toISOString(); }
          else rows.push({ uid: user.uid, stars: picked, review: review, name: name, updatedAt: new Date().toISOString() });
          paint();
        } catch (e) {
          st.textContent = 'ماحصلش الحفظ: ' + reasonOf(e);
          st.className = 'status err';
        }
      });
    }
  }

  /* ---------- الإقلاع ---------- */
  async function boot(kind, slug) {
    var root = document.getElementById('root');
    if (root) root.innerHTML = '<div class="skel" style="height:120px;margin-bottom:14px"></div><div class="skel" style="height:80px"></div>';
    state.apps = sortApps(await readSnapshot());
    var live = await readLive();
    merge(live);
    if (kind === 'app') { mountApp(root, slug); return; }

    mountHome(root);
    var q = document.getElementById('q');
    if (q) {
      q.addEventListener('input', function () { state.query = q.value; renderList(); });
      q.addEventListener('keydown', function (e) { if (e.key === 'Escape') { q.value = ''; state.query = ''; renderList(); } });
    }
    document.addEventListener('click', function (e) {
      var chip = e.target.closest && e.target.closest('.chip');
      if (!chip) return;
      state.category = chip.getAttribute('data-cat') || '';
      renderList();
    });
  }

  window.Store = {
    boot: boot,
    state: state,
    home: function () { mountHome(document.getElementById('root')); },
    app: function (slug) { mountApp(document.getElementById('root'), slug); }
  };
})();
