/* =========================================================================
   منطق المتجر: يقرا data/catalog.json ويرندر منه وبس.
   الصفحة الرئيسية = أيقونات التطبيقات. صفحة التطبيق = الأيقونة والاسم وزرار
   التحميل، وتحتها صور التطبيق. مفيش أرقام مخترعة ومفيش تقييمات وهمية.
   ========================================================================= */
(function () {
  var SNAPSHOT = 'data/catalog.json';
  var state = { apps: [], generatedAt: null, error: null };

  /* ---------- أدوات صغيرة ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function brand() { return window.BRAND || {}; }
  function sortApps(list) {
    return list.slice().sort(function (a, b) {
      return (a.order == null ? 99 : a.order) - (b.order == null ? 99 : b.order);
    });
  }
  function visibleApps() {
    return state.apps.filter(function (a) { return a.status !== 'hidden'; });
  }
  function appHref(app) { return 'app.html?app=' + encodeURIComponent(app.slug); }
  function canDownload(app) {
    return app.status === 'live' && !!app.downloadUrl && !app.fileMissing;
  }

  var ICON = {
    grid: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
    app: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
    download: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v10m0 0 4.2-4.2M12 14 7.8 9.8"/><path d="M4.5 18.5h15"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.6l5 5 10-11"/></svg>',
    retry: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19.5 4v4.5H15"/></svg>'
  };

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

  /* ---------- التابات والتنقّل ---------- */
  function paintChrome(kind, app) {
    var tabs = [
      { key: 'home', label: 'التطبيقات', href: 'index.html', icon: ICON.grid }
    ];
    if (app) {
      tabs.push({ key: 'app', label: app.nameAr || app.nameEn, href: appHref(app), icon: ICON.app });
    }
    var bar = document.getElementById('tabbar');
    var nav = document.getElementById('headNav');
    var showBar = tabs.length > 1;
    document.body.classList.toggle('no-tabbar', !showBar);
    if (bar) {
      bar.hidden = !showBar;
      bar.innerHTML = !showBar ? '' : '<div class="in">' + tabs.map(function (t) {
        var on = t.key === kind;
        return '<a class="tab' + (on ? ' on' : '') + '" href="' + t.href + '"' +
          (on ? ' aria-current="page"' : '') + '>' + t.icon +
          '<span>' + esc(t.label) + '</span><span class="dot"></span></a>';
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

  /* ---------- أيقونة التطبيق ---------- */
  function appIconHtml(app) {
    var src = app.iconCard || app.icon;
    if (!src) {
      return '<span class="pic ph">' + esc((app.nameAr || app.nameEn || '?').slice(0, 1)) + '</span>';
    }
    return '<span class="pic"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" width="512" height="512"></span>';
  }

  /* ---------- الصفحة الرئيسية: أيقونات وبس ---------- */
  function mountHome(root) {
    var all = visibleApps();
    paintChrome('home', all.length === 1 ? all[0] : null);
    if (!all.length) {
      root.innerHTML = '<div class="empty">المتجر فاضي دلوقتي، وأول تطبيق بيظهر هنا أول ما ينزل.</div>';
      return;
    }
    var cats = [];
    all.forEach(function (a) {
      (a.categories || []).forEach(function (c) { if (cats.indexOf(c) === -1) cats.push(c); });
    });
    var title = cats.length === 1 ? cats[0] : 'التطبيقات';
    root.innerHTML =
      '<div class="sec-head"><h2>' + esc(title) + '</h2></div>' +
      '<div class="drawer">' + all.map(function (app) {
        return '<a class="appicon" href="' + appHref(app) + '">' + appIconHtml(app) +
          '<span class="nm">' + esc(app.nameAr || app.nameEn) + '</span>' +
          (app.currentVersionName ? '<span class="ver" dir="ltr">' + esc(app.currentVersionName) + '</span>' : '') +
          '</a>';
      }).join('') + '</div>';
  }

  /* ---------- صفحة التطبيق ---------- */
  function shotsHtml(app) {
    var list = (app.screenshots || []).map(function (s) {
      return typeof s === 'string' ? { src: s } : s;
    }).filter(function (s) { return s && s.src; });
    if (!list.length) return '';
    return '<section class="shots-block"><div class="shots" aria-label="صور من التطبيق">' +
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

  function fileNameOf(url) {
    var m = String(url).split('?')[0].split('#')[0].split('/').pop();
    return m || 'app.apk';
  }

  function mountApp(root, slug) {
    var app = state.apps.filter(function (a) { return a.slug === slug || a.id === slug; })[0];
    paintChrome('app', app || null);
    if (!app) {
      root.innerHTML = '<div class="empty">التطبيق ده مش موجود في المتجر. <a href="index.html" style="text-decoration:underline">ارجع للتطبيقات</a>.</div>';
      return;
    }
    document.title = (app.nameAr || app.nameEn) + ' — ' + (brand().nameAr || '');
    var dl = canDownload(app);
    root.innerHTML =
      '<section class="app-top">' +
        '<span class="icon">' + (app.icon
          ? '<img src="' + esc(app.icon) + '" alt="" width="512" height="512">'
          : esc((app.nameAr || app.nameEn || '?').slice(0, 1))) + '</span>' +
        '<h1>' + esc(app.nameAr || app.nameEn) + '</h1>' +
        (dl
          ? '<a class="dl" id="dl" href="' + esc(app.downloadUrl) + '" download="' + esc(fileNameOf(app.downloadUrl)) + '"' +
            ' aria-label="تحميل ' + esc(app.nameAr || app.nameEn) + '">' +
              '<span class="fill" aria-hidden="true"></span>' +
              '<span class="ico">' + ICON.download + '</span>' +
              '<span class="lbl" role="status" aria-live="polite">تحميل</span>' +
            '</a>'
          : '<span class="dl is-error" aria-disabled="true"><span class="ico">' + ICON.retry + '</span><span class="lbl">مش متاح</span></span>') +
      '</section>' +
      (app.buildNoteAr ? '<p class="app-note">' + esc(app.buildNoteAr) + '</p>' : '') +
      shotsHtml(app);

    var link = document.getElementById('dl');
    if (link) wireDownload(link);
    mountShots(root);
  }

  /* ---------- التحميل: تقدّم حقيقي، وبعدين حالة خلص ---------- */
  function wireDownload(link) {
    var url = link.getAttribute('href');
    var state = 'idle';
    var blobUrl = null;
    var fill = link.querySelector('.fill');
    var lbl = link.querySelector('.lbl');
    var ico = link.querySelector('.ico');

    function setLabel(html) { lbl.innerHTML = html; }
    function setIcon(svg) { ico.innerHTML = svg; }

    function triggerSave(href) {
      var a = document.createElement('a');
      a.href = href;
      a.download = link.getAttribute('download') || 'app.apk';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }

    link.addEventListener('click', function (ev) {
      if (state === 'done') {
        ev.preventDefault();
        triggerSave(blobUrl);          /* نفس الملف من الذاكرة، من غير تنزيل تاني */
        return;
      }
      if (state === 'working') { ev.preventDefault(); return; }
      if (state === 'error') { return; }  /* سيب المتصفح ينزّل زي أي لينك */
      if (!window.fetch || !window.ReadableStream || !window.URL || !URL.createObjectURL) return;
      ev.preventDefault();
      start();
    });

    async function start() {
      state = 'working';
      link.classList.add('is-working');
      link.setAttribute('aria-busy', 'true');
      setIcon(ICON.download);
      setLabel('<span dir="ltr">0٪</span>');
      fill.style.width = '0%';
      var shown = -1;

      function paint(p) {
        if (p === shown) return;
        shown = p;
        fill.style.width = p + '%';
        setLabel('<span dir="ltr">' + p + '٪</span>');
      }

      try {
        var res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) throw new Error('http ' + res.status);
        var total = Number(res.headers.get('content-length')) || 0;
        var reader = res.body.getReader();
        var chunks = [];
        var got = 0;
        for (;;) {
          var r = await reader.read();
          if (r.done) break;
          chunks.push(r.value);
          got += r.value.length;
          if (total) paint(Math.min(99, Math.round(got / total * 100)));
        }
        var blob = new Blob(chunks, { type: 'application/vnd.android.package-archive' });
        blobUrl = URL.createObjectURL(blob);
        paint(100);
        state = 'done';
        link.classList.remove('is-working');
        link.classList.add('is-done');
        link.removeAttribute('aria-busy');
        setIcon(ICON.check);
        setLabel('تم التحميل');
        triggerSave(blobUrl);
      } catch (e) {
        state = 'error';
        link.classList.remove('is-working');
        link.classList.add('is-error');
        link.removeAttribute('aria-busy');
        fill.style.width = '0%';
        setIcon(ICON.retry);
        setLabel('جرّب تاني');
      }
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

  /* ---------- الإقلاع ---------- */
  async function boot(kind, slug) {
    var root = document.getElementById('root');
    if (root) {
      root.classList.toggle('is-home', kind !== 'app');
      root.innerHTML = '<div class="skel"></div>';
    }
    state.apps = sortApps(await readSnapshot());
    if (kind === 'app') { mountApp(root, slug); return; }
    mountHome(root);
  }

  window.Store = {
    boot: boot,
    state: state,
    home: function () { mountHome(document.getElementById('root')); },
    app: function (slug) { mountApp(document.getElementById('root'), slug); }
  };
})();
