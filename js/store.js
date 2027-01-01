/* =========================================================================
   منطق المتجر: يقرا اللقطة الثابتة ويرندر منها، وبعدين بياخد القيم الحية من
   Firestore لو متاحة. لو فايربيز وقع، الصفحة بتفضل شغالة من اللقطة.
   مفيش أي كتابة هنا ومفيش أي توكن في المتصفح.
   ========================================================================= */
(function () {
  var SNAPSHOT = 'data/catalog.json';
  var state = { apps: [], live: false, generatedAt: null, error: null };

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

  function sortApps(list) {
    return list.slice().sort(function (a, b) {
      return (a.order == null ? 99 : a.order) - (b.order == null ? 99 : b.order);
    });
  }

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
      /* الإصدارات وعلامة الملف الناقص بتيجي من اللقطة، مش من Firestore */
      merged.releases = a.releases || [];
      merged.fileMissing = a.fileMissing;
      return merged;
    });
    live.forEach(function (l) {
      if (!out.some(function (a) { return a.id === l.id || a.slug === l.slug; })) out.push(l);
    });
    state.apps = sortApps(out);
    state.live = true;
  }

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
      '<div class="meta">' + statusBadge(app) + '<span>' + v + '</span>' +
      (app.sizeBytes ? '<span>' + mb(app.sizeBytes) + '</span>' : '') + '</div>' +
      '</a>';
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

  function mountHome(root) {
    var b = brand();
    var live = state.apps.filter(function (a) { return a.status !== 'hidden'; });
    root.innerHTML =
      '<div class="hero"><h1>' + esc(b.taglineAr || 'كل تطبيقاتنا في مكان واحد') + '</h1>' +
      '<p>تطبيقات ' + esc(b.ownerAr || '') + '، صفحة لكل تطبيق، وكل إصدار بتاريخه. التحميل مباشر من غير متجر.</p></div>' +
      (live.length
        ? '<div class="grid">' + live.map(card).join('') + '</div>'
        : '<div class="empty">مفيش تطبيقات معروضة دلوقتي.</div>') +
      (state.generatedAt ? '<p class="note">آخر تحديث ' + dateAr(state.generatedAt) + '</p>' : '');
  }

  /* الزرار بيظهر بس لما يبقى فيه فعل: التحميل متاح، أو الصفحة الأصلية موجودة.
     لو التطبيق «قريب» مفيش زرار بيقول «قريب» تاني — الشارة فوق كفاية. */
  function actionsHtml(app, canDownload) {
    var btns = '';
    if (canDownload) {
      btns += '<a class="btn" href="' + esc(app.downloadUrl) + '" download>تحميل ' + esc(app.nameAr || app.nameEn) + '</a>';
    }
    if (app.pageUrl) btns += '<a class="btn ghost" href="' + esc(app.pageUrl) + '">الصفحة الأصلية</a>';
    return btns ? '<div class="actions">' + btns + '</div>' : '';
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
    root.innerHTML =
      '<div class="app-head">' +
        (app.icon
          ? '<img class="icon" src="' + esc(app.icon) + '" alt="">'
          : '<span class="icon ph">' + esc((app.nameAr || app.nameEn || '?').slice(0, 1)) + '</span>') +
        '<div><h1>' + esc(app.nameAr || app.nameEn) + '</h1>' +
        '<div class="tag">' + esc(app.taglineAr || '') + '</div>' +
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
      '<section class="block"><h2>سجل الإصدارات</h2>' + releaseRows(app) + '</section>' +
      install;
  }

  async function boot(kind, slug) {
    var root = document.getElementById('root');
    if (root) root.innerHTML = '<div class="skel" style="height:120px;margin-bottom:14px"></div><div class="skel" style="height:80px"></div>';
    state.apps = sortApps(await readSnapshot());
    var live = await readLive();
    merge(live);
    if (kind === 'app') mountApp(root, slug); else mountHome(root);
  }

  window.Store = {
    boot: boot,
    state: state,
    /* اختبارات يدوية: Store.renderHome() بعد ما تحمّل */
    home: function () { mountHome(document.getElementById('root')); },
    app: function (slug) { mountApp(document.getElementById('root'), slug); }
  };
})();
