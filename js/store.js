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
      (state.category ? esc(state.category) : (norm(state.query) ? 'نتايج البحث' : (all.length === 1 ? 'التطبيقات' : 'كل التطبيقات'))) +
      '</h2><span class="dim">' + (rows.length === 1 ? 'تطبيق واحد' : rows.length + ' تطبيق') + '</span></div>';

    var chipRow = chips.length
      ? '<div class="chips">' +
        '<button class="chip' + (state.category ? '' : ' on') + '" data-cat="">الكل</button>' +
        chips.map(function (c) {
          return '<button class="chip' + (state.category === c.name ? ' on' : '') + '" data-cat="' + esc(c.name) + '">' +
            esc(c.name) + (all.length > 1 ? ' <span class="dim">' + c.count + '</span>' : '') + '</button>';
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
    var shotList = (app.screenshots || []).map(function (s) {
      return typeof s === 'string' ? { src: s } : s;
    }).filter(function (s) { return s && s.src; });
    var shots = shotList.length
      ? '<section class="block shots-block"><h2>صور من التطبيق</h2>' +
        '<div class="shots" aria-label="صور من التطبيق">' +
        shotList.map(function (s, i) {
          return '<img src="' + esc(s.src) + '" alt="' + esc(s.alt || '') + '"' +
            (s.w && s.h ? ' width="' + esc(s.w) + '" height="' + esc(s.h) + '"' : '') +
            (i === 0 ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"') +
            ' decoding="async">';
        }).join('') +
        '</div>' +
        (shotList.length > 1
          ? '<div class="shot-dots">' + shotList.map(function (_, i) {
              return '<span class="dot' + (i === 0 ? ' on' : '') + '"></span>';
            }).join('') + '</div>'
          : '') +
        '</section>'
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
      '<section class="block" id="ratings"><h2>التقييمات</h2><div id="ratingsBox">' + ratingsShell(app) + '</div></section>' +
      ((app.releases && app.releases.length) ? '<section class="block"><h2>سجل الإصدارات</h2>' + releaseRows(app) + '</section>' : '') +
      install;

    mountShots(root);
    mountRatings(app);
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
        var r = im.getBoundingClientRect();
        var d = Math.abs((r.left + r.width / 2) - mid);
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
      return '<div class="notice">' +
        '<b>لسه مفيش تقييمات للتطبيق ده.</b> أول ما حد يقيّمه هتظهر هنا.' +
        '</div>';
    }
    return '<p class="status wait" id="rateLoading">بيحمّل التقييمات…</p>';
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
    var app, db, auth;
    try {
      app = appMod.initializeApp(fb());
      db = fs.getFirestore(app);
      auth = authMod.getAuth(app);
    } catch (e) {
      box.innerHTML = '<div class="notice">التقييمات مش قادرة تتصل بفايربيز: ' + esc(e.message || e) + '</div>';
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
          '<textarea class="field" id="reviewText" maxlength="300" placeholder="اكتب رأيك في التطبيق (اختياري)"></textarea>' +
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
        st.textContent = 'بيتحفظ…'; st.className = 'status wait';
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
          var mine = rows.filter(function (r) { return r.uid === user.uid; })[0];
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
