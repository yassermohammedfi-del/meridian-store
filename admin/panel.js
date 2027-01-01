/* =========================================================================
   واجهة اللوحة. مابتكلمش فايربيز ولا أي حاجة تانية مباشرة: بتاخد backend
   فيه نفس الدوال، فتقدر تشتغل على Firebase الحقيقي أو على نسخة تجريبية.
   الإصدارات نفسها مش من هنا: بتيجي من GitHub Releases، واللوحة بتضيف العربي بس.
   ========================================================================= */
const dateAr = (iso) => {
  if (!iso) return '';
  try { return new Date(iso).toLocaleDateString('ar-EG', { day: '2-digit', month: 'long', year: 'numeric' }); }
  catch (e) { return ''; }
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mb = (b) => b ? (b / 1048576).toFixed(1) + ' م.ب' : '';

const HTML = `
<section id="p_gate" class="card gate" hidden>
  <h2>دخول الفريق</h2>
  <p class="hint">بجوجل، وبس الإيميلات المضافة في قائمة الفريق.</p>
  <button class="btn" id="p_signInBtn">دخول بجوجل</button>
  <p class="status" id="p_gateStatus"></p>
</section>

<section id="p_denied" class="card gate" hidden>
  <h2>الإيميل ده مش في قائمة الفريق</h2>
  <p class="hint" id="p_deniedMsg"></p>
  <button class="btn ghost" id="p_retryBtn">حاول بإيميل تاني</button>
</section>

<section id="p_panel" hidden>
  <div class="applist" id="p_applist"></div>

  <div class="card">
    <h2>بيانات التطبيق</h2>
    <p class="hint">الاسم والتاجلاين والوصف والصور. الحفظ هنا بيظهر على الموقع من غير أي كود.</p>
    <div class="row">
      <input class="field" id="p_nameAr" placeholder="الاسم بالعربي">
      <input class="field" id="p_nameEn" placeholder="Name (English)">
      <input class="field" id="p_slug" placeholder="slug في الرابط">
    </div>
    <input class="field" id="p_taglineAr" placeholder="تاجلاين">
    <textarea class="field" id="p_descriptionAr" placeholder="وصف التطبيق"></textarea>
    <div class="row">
      <input class="field" id="p_icon" placeholder="أيقونة صفحة التطبيق">
      <input class="field" id="p_iconCard" placeholder="أيقونة الكارت في المتجر">
    </div>
    <div class="row">
      <input class="field" id="p_order" placeholder="الترتيب" inputmode="numeric">
      <select class="field" id="p_status">
        <option value="live">متاح</option>
        <option value="soon">قريب</option>
        <option value="hidden">مخفي</option>
      </select>
    </div>
    <textarea class="field" id="p_shots" placeholder="روابط الصور، كل رابط في سطر"></textarea>
    <div class="row">
      <input class="field" id="p_repo" placeholder="الريبو على GitHub، مثال owner/repo">
      <input class="field" id="p_page" placeholder="رابط صفحة التطبيق (اختياري)">
    </div>
    <p class="hint">الإصدارات وروابط التحميل مش بتتكتب هنا: بتتقرا من Releases الريبو اللي فوق.</p>
    <button class="btn" id="p_saveAppBtn">حفظ بيانات التطبيق</button>
    <p class="status" id="p_appStatus"></p>
  </div>

  <div class="card">
    <h2>ملاحظات الإصدار</h2>
    <p class="hint">الإصدارات بتيجي من GitHub Releases. هنا بتضيف الكلام العربي بس — مفيش زرار في اللوحة ينشر إصدار ولا يرفع ملف.</p>
    <select class="field" id="p_noteTag"></select>
    <p class="hint" id="p_noteMeta"></p>
    <textarea class="field" id="p_noteAr" placeholder="ملاحظات الإصدار بالعربي"></textarea>
    <button class="btn" id="p_saveNoteBtn">حفظ الملاحظات</button>
    <p class="status" id="p_noteStatus"></p>
  </div>

  <div class="card">
    <h2>التقييمات</h2>
    <p class="hint">ده اللي الناس كتبته على صفحة التطبيق. «امسح» بتشيل التقييم من الموقع على طول — اضغطها مرة، وهتسألك مرة تانية، وبعدها بيتشال.</p>
    <div id="p_ratingList"><p class="status wait">بيحمّل…</p></div>
    <p class="status" id="p_ratingStatus"></p>
  </div>

  <div class="card">
    <h2>الإصدارات</h2>
    <p class="hint">ده اللي الـAction جابه من GitHub Releases. إصدار جديد بيظهر هنا بعد ما تعمله Release على GitHub، مش من اللوحة.</p>
    <div id="p_relList"></div>
  </div>

  <div class="card">
    <h2>التحكم عن بعد</h2>
    <p class="hint" id="p_cfgPath"></p>
    <button class="btn ghost" id="p_toggleBtn" aria-pressed="false">التطبيق شغال</button>
    <p class="status" id="p_toggleStatus"></p>
    <div class="row" style="margin-top:10px">
      <input class="field" id="p_min" placeholder="أقل بناء مسموح" inputmode="numeric">
      <input class="field" id="p_message" placeholder="رسالة التحديث">
    </div>
    <input class="field" id="p_banner" placeholder="بانر أعلى الشاشة الرئيسية">
    <div class="row">
      <button class="btn" id="p_saveCfgBtn">حفظ الإعدادات</button>
      <button class="btn ghost" id="p_clearBannerBtn">مسح البانر</button>
    </div>
    <p class="status" id="p_cfgStatus"></p>
  </div>

  <div class="card">
    <h2>سجل التغييرات</h2>
    <p class="hint">آخر التعديلات على الإعدادات، مكتوبة على السيرفر مش على الجهاز.</p>
    <div id="p_histList"></div>
  </div>
</section>`;

export function mountPanel(backend, opts = {}) {
  const host = document.getElementById('panelMount');
  host.innerHTML = HTML;
  const $ = (id) => document.getElementById('p_' + id);
  const show = (k) => ['gate', 'denied', 'panel'].forEach(n => { const el = $(n); if (el) el.hidden = (n !== k); });
  const setStatus = (id, text, kind) => { const el = $(id); if (!el) return; el.textContent = text || ''; el.className = 'status' + (kind ? ' ' + kind : ''); };

  let me = null, role = null, current = null, currentId = null, cfg = {};
  let unsubApp = null, unsubNotes = null, unsubCfg = null, unsubRatings = null;
  let snapshot = null, snapshotError = null, noteMap = {};
  const canEdit = () => role === 'owner' || role === 'editor';

  const stopAll = () => {
    [unsubApp, unsubNotes, unsubCfg, unsubRatings].forEach(f => { if (f) { try { f(); } catch (e) {} } });
    unsubApp = unsubNotes = unsubCfg = unsubRatings = null;
  };

  /* اللقطة المولّدة: نفس الملف اللي الموقع بيرندر منه. اللوحة بتقراه عشان
     تعرف الإصدارات اللي على GitHub من غير ما تكلّم GitHub من المتصفح. */
  async function loadSnapshot(force) {
    if (snapshot && !force) return snapshot;
    try {
      const r = await fetch('../data/catalog.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('catalog ' + r.status);
      snapshot = await r.json();
      snapshotError = null;
    } catch (e) {
      snapshot = { apps: [] };
      snapshotError = String((e && e.message) || e);
    }
    return snapshot;
  }
  const releasesOf = (id) => {
    const a = ((snapshot && snapshot.apps) || []).find(x => x.id === id || x.slug === id);
    return (a && a.releases) || [];
  };

  $('signInBtn').addEventListener('click', async () => {
    setStatus('gateStatus', 'بيفتح نافذة جوجل…', 'wait');
    try { await backend.signIn(); }
    catch (e) { setStatus('gateStatus', (e && (e.code || e.message)) || 'فشل الدخول', 'err'); }
  });
  $('retryBtn').addEventListener('click', async () => { try { await backend.signOut(); } catch (e) {} show('gate'); });

  backend.onAuth(async (state) => {
    stopAll();
    me = null; role = null;
    if (opts.onAuth) opts.onAuth(state);
    if (!state || state.status === 'signed-out') { show('gate'); return; }
    if (state.status === 'denied') {
      $('deniedMsg').textContent = 'الإيميل: ' + state.email + '. اطلب من صاحب المشروع يضيفه في admins.';
      show('denied');
      return;
    }
    me = state.email; role = state.role;
    show('panel');
    await loadSnapshot(true);
    await loadApps();
    if (!canEdit()) {
      ['saveAppBtn', 'saveNoteBtn', 'saveCfgBtn', 'clearBannerBtn', 'toggleBtn'].forEach(k => { if ($(k)) $(k).disabled = true; });
      setStatus('appStatus', 'دورك «مشاهدة» بس: بتشوف كل حاجة، ومش هتقدر تحفظ ولا تعدّل.', 'wait');
    }
    if (opts.afterAuth) opts.afterAuth(api);
  });

  async function loadApps() {
    const box = $('applist');
    box.innerHTML = '';
    let docs = [];
    try { docs = await backend.listApps(); }
    catch (e) { box.innerHTML = '<p class="status err">مش قادر أقرا التطبيقات: ' + esc(e.code || e.message) + '</p>'; return; }
    if (!docs.length) { box.innerHTML = '<p class="status wait">مفيش تطبيقات في قاعدة البيانات لسه.</p>'; return; }
    docs.forEach(a => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = a.nameAr || a.nameEn || a.id;
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', () => select(a.id, btn));
      box.appendChild(btn);
    });
    select(docs[0].id, box.firstChild);
  }

  function select(id, btn) {
    stopAll();
    currentId = id;
    noteMap = {};
    [...$('applist').children].forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    $('cfgPath').textContent = id === 'loadly'
      ? 'Loadly بيقرا من config/global زي ما هو، فالمسار ده ثابت ومش بنغيّره.'
      : 'المسار: apps/' + id + '/config/main';
    $('relList').innerHTML = '<p class="status wait">بيحمّل…</p>';

    unsubApp = backend.watchApp(id, (a) => { current = a; fillApp(a); },
      (e) => setStatus('appStatus', 'قراءة التطبيق فشلت: ' + (e.code || e.message), 'err'));

    unsubNotes = backend.watchNotes(id, (notes) => {
      noteMap = notes || {};
      renderReleaseBlock();
    }, (e) => setStatus('noteStatus', 'قراءة الملاحظات فشلت: ' + (e.code || e.message), 'err'));

    unsubCfg = backend.watchConfig(id, (data) => fillCfg(data),
      (e) => setStatus('cfgStatus', 'قراءة الإعدادات فشلت: ' + (e.code || e.message), 'err'));

    $('ratingList').innerHTML = '<p class="status wait">بيحمّل…</p>';
    if (backend.watchRatings) {
      unsubRatings = backend.watchRatings(id, renderRatings,
        (e) => { $('ratingList').innerHTML = '<p class="status err">قراءة التقييمات فشلت: ' + esc(e.code || e.message) + '</p>'; });
    } else {
      $('ratingList').innerHTML = '<p class="status wait">النسخة دي مش بتقرا تقييمات.</p>';
    }

    loadSnapshot().then(renderReleaseBlock);
    loadHistory();
  }

  function renderReleaseBlock() {
    const rows = releasesOf(currentId);
    const sel = $('noteTag');
    const prev = sel.value;

    if (!rows.length) {
      sel.innerHTML = '<option value="">مفيش إصدارات</option>';
      sel.disabled = true;
      $('saveNoteBtn').disabled = true;
      $('noteAr').value = '';
      $('noteMeta').textContent = snapshotError
        ? 'مش قادر أقرا اللقطة (data/catalog.json): ' + snapshotError
        : 'مفيش إصدارات للتطبيق ده لحد دلوقتي. اعمل Release على GitHub، وبعد ما الـAction يشتغل هيظهر هنا.';
      $('relList').innerHTML = '<p class="status wait">مفيش إصدارات لسه.</p>';
      return;
    }

    sel.disabled = !canEdit();
    $('saveNoteBtn').disabled = !canEdit();
    sel.innerHTML = rows.map(r =>
      '<option value="' + esc(r.tag) + '">' + esc(r.versionName || r.tag) + ' · ' + esc(dateAr(r.publishedAt)) + '</option>'
    ).join('');
    if (prev && rows.some(r => r.tag === prev)) sel.value = prev;
    fillNoteText();
    renderReleases(rows);
  }

  function fillNoteText() {
    const tag = $('noteTag').value;
    const row = releasesOf(currentId).find(r => r.tag === tag) || {};
    $('noteAr').value = (noteMap[tag] && noteMap[tag].noteAr) || row.notesAr || '';
    $('noteMeta').textContent = row.assetName
      ? 'الملف: ' + row.assetName + (row.sizeBytes ? ' · ' + mb(row.sizeBytes) : '')
      : 'الإصدار ده مفيهوش ملف APK، فمش هيظهر بزرار تحميل على الموقع.';
  }

  $('noteTag').addEventListener('change', fillNoteText);

  function fillApp(a) {
    $('nameAr').value = a.nameAr || '';
    $('nameEn').value = a.nameEn || '';
    $('slug').value = a.slug || a.id || '';
    $('taglineAr').value = a.taglineAr || '';
    $('descriptionAr').value = a.descriptionAr || '';
    $('icon').value = a.icon || '';
    $('iconCard').value = a.iconCard || '';
    $('order').value = a.order == null ? '' : a.order;
    $('status').value = a.status || 'soon';
    $('shots').value = (a.screenshots || []).join('\n');
    $('repo').value = a.repo || '';
    $('page').value = a.pageUrl || '';
  }

  $('saveAppBtn').addEventListener('click', async () => {
    if (!canEdit() || !currentId) return;
    const payload = {
      nameAr: $('nameAr').value.trim(),
      nameEn: $('nameEn').value.trim(),
      slug: ($('slug').value.trim() || currentId).toLowerCase(),
      taglineAr: $('taglineAr').value.trim(),
      descriptionAr: $('descriptionAr').value.trim(),
      icon: $('icon').value.trim() || null,
      iconCard: $('iconCard').value.trim() || null,
      order: Number($('order').value || 99),
      status: $('status').value,
      screenshots: $('shots').value.split('\n').map(s => s.trim()).filter(Boolean),
      repo: $('repo').value.trim() || null,
      pageUrl: $('page').value.trim() || null,
      updatedAt: new Date().toISOString()
    };
    setStatus('appStatus', 'بيحفظ…', 'wait');
    try {
      await backend.saveApp(currentId, payload);
      setStatus('appStatus', 'اتحفظ. الموقع هياخده مع أول تحديث للقطة.', 'ok');
      backend.logChange('app:' + currentId, null, payload.nameAr);
      loadHistory();
      loadApps();
    } catch (e) { setStatus('appStatus', 'ماحصلش الحفظ: ' + (e.code || e.message), 'err'); }
  });

  $('saveNoteBtn').addEventListener('click', async () => {
    if (!canEdit() || !currentId) return;
    const tag = $('noteTag').value;
    if (!tag) { setStatus('noteStatus', 'اختار إصدار الأول.', 'err'); return; }
    const noteAr = $('noteAr').value.trim();
    setStatus('noteStatus', 'بيحفظ…', 'wait');
    try {
      await backend.saveNote(currentId, tag, { noteAr, updatedAt: new Date().toISOString(), updatedBy: me });
      setStatus('noteStatus', 'اتحفظت ملاحظات ' + tag + '. مش هتظهر على الموقع غير بعد ما الـAction يحدّث اللقطة — راجع إن الإصدار مرفوع فعلاً على GitHub والـAction شغّال.', 'ok');
      backend.logChange('note:' + currentId + ':' + tag, null, noteAr.slice(0, 40));
      loadHistory();
    } catch (e) { setStatus('noteStatus', 'ماحصلش الحفظ: ' + (e.code || e.message), 'err'); }
  });

  function renderRatings(rows) {
    const box = $('ratingList');
    if (!box) return;
    const list = (rows || []).slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    const stars = list.map(r => Number(r.stars) || 0).filter(n => n >= 1 && n <= 5);
    const avg = stars.length ? (stars.reduce((a, b) => a + b, 0) / stars.length) : 0;
    if (!list.length) {
      box.innerHTML = '<p class="status wait">مفيش تقييمات لسه.</p>';
      return;
    }
    box.innerHTML =
      '<p class="hint" style="margin-bottom:10px"><b>' + avg.toFixed(1) + ' من 5</b> · ' + list.length + ' تقييم</p>' +
      list.map(r => {
        const uid = esc(r.uid || '');
        const name = esc(r.name || 'مستخدم');
        const n = Math.round(Number(r.stars) || 0);
        return '<div class="review" style="display:flex;gap:12px;align-items:flex-start;justify-content:space-between">' +
          '<div style="min-width:0">' +
            '<div style="font-size:.84rem;font-weight:800">' + ('★'.repeat(Math.max(0, Math.min(5, n)))) +
              '<span style="color:var(--navy-soft);font-weight:600"> · ' + name + ' · ' + esc(dateAr(r.updatedAt)) + '</span></div>' +
            (r.review ? '<p style="color:var(--navy-soft);font-weight:600;font-size:.9rem;margin-top:2px">' + esc(r.review) + '</p>' : '') +
          '</div>' +
          '<button class="btn ghost" type="button" data-uid="' + uid + '" data-step="0"' + (canEdit() ? '' : ' disabled') + '>امسح</button>' +
        '</div>';
      }).join('');

    box.querySelectorAll('button[data-uid]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const uid = btn.getAttribute('data-uid');
        if (btn.getAttribute('data-step') !== '1') {
          btn.setAttribute('data-step', '1');
          btn.textContent = 'متأكد؟ امسح';
          return;
        }
        btn.disabled = true;
        setStatus('ratingStatus', 'بيمسح…', 'wait');
        try {
          await backend.deleteRating(currentId, uid);
          setStatus('ratingStatus', 'اتمسح من الموقع.', 'ok');
        } catch (e) {
          btn.disabled = false;
          btn.setAttribute('data-step', '0');
          btn.textContent = 'امسح';
          setStatus('ratingStatus', 'ماحصلش المسح: ' + (e.code || e.message), 'err');
        }
      });
    });
  }

  function renderReleases(rows) {
    if (!rows.length) { $('relList').innerHTML = '<p class="status wait">مفيش إصدارات لسه.</p>'; return; }
    $('relList').innerHTML = '<table class="rel"><thead><tr><th>الإصدار</th><th>بناء</th><th>الحجم</th><th>التاريخ</th><th>الملف</th><th>ملاحظات عربي</th></tr></thead><tbody>' +
      rows.map(r => '<tr><td class="v">' + esc(r.versionName || r.tag) + '</td>' +
        '<td>' + (r.versionCode == null ? '—' : esc(r.versionCode)) + '</td>' +
        '<td>' + mb(r.sizeBytes) + '</td>' +
        '<td>' + esc(dateAr(r.publishedAt)) + '</td>' +
        '<td>' + (r.downloadUrl ? '<a href="' + esc(r.downloadUrl) + '" target="_blank" rel="noopener">' + esc(r.assetName || 'فتح') + '</a>' : '<span class="note">مفيش ملف</span>') + '</td>' +
        '<td>' + (r.notesAr ? esc(r.notesAr) : '<span class="note">—</span>') + '</td></tr>').join('') +
      '</tbody></table>';
  }

  function fillCfg(data) {
    cfg = data || {};
    const on = cfg.enabled === true;
    $('toggleBtn').textContent = on ? 'التطبيق شغال' : 'التطبيق مقفول';
    $('toggleBtn').setAttribute('aria-pressed', String(on));
    $('min').value = cfg.minVersionCode == null ? '' : cfg.minVersionCode;
    $('message').value = cfg.message || '';
    $('banner').value = cfg.banner || '';
    $('clearBannerBtn').disabled = !cfg.banner;
  }

  $('toggleBtn').addEventListener('click', async () => {
    if (!canEdit() || !currentId) return;
    const next = cfg.enabled !== true;
    setStatus('toggleStatus', 'بيحفظ…', 'wait');
    try {
      await backend.saveConfig(currentId, { enabled: next });
      setStatus('toggleStatus', next ? 'اتفتح.' : 'اتقفل.', 'ok');
      backend.logChange('enabled:' + currentId, cfg.enabled === true, next);
      loadHistory();
    } catch (e) { setStatus('toggleStatus', 'ماحصلش: ' + (e.code || e.message), 'err'); }
  });

  $('saveCfgBtn').addEventListener('click', async () => {
    if (!canEdit() || !currentId) return;
    const min = $('min').value.trim();
    const payload = { message: $('message').value.trim(), banner: $('banner').value.trim() };
    if (min !== '') payload.minVersionCode = Number(min);
    setStatus('cfgStatus', 'بيحفظ…', 'wait');
    try {
      await backend.saveConfig(currentId, payload);
      setStatus('cfgStatus', 'اتحفظ.', 'ok');
      backend.logChange('config:' + currentId, null, JSON.stringify(payload));
      loadHistory();
    } catch (e) { setStatus('cfgStatus', 'ماحصلش: ' + (e.code || e.message), 'err'); }
  });

  $('clearBannerBtn').addEventListener('click', async () => {
    if (!canEdit() || !currentId) return;
    try {
      await backend.saveConfig(currentId, { banner: '' });
      setStatus('cfgStatus', 'البانر اتمسح.', 'ok');
    } catch (e) { setStatus('cfgStatus', 'ماحصلش: ' + (e.code || e.message), 'err'); }
  });

  async function loadHistory() {
    try {
      const rows = await backend.listHistory();
      $('histList').innerHTML = rows.length
        ? rows.map(r => '<div style="font-size:.82rem;font-weight:600;padding:6px 0;border-bottom:1px solid rgba(34,48,60,.07)">' +
            '<b>' + esc(r.field) + '</b> ← ' + esc(String(r.to == null ? '—' : r.to).slice(0, 60)) +
            ' <span style="color:var(--navy-soft)">(' + esc(r.by || '') + ')</span></div>').join('')
        : '<p class="status wait">مفيش تغييرات مسجّلة لسه.</p>';
    } catch (e) {
      $('histList').innerHTML = '<p class="status err">قراءة السجل فشلت: ' + esc(e.code || e.message) + '</p>';
    }
  }

  const api = {
    select, loadApps, refreshReleases: () => loadSnapshot(true).then(renderReleaseBlock),
    get currentId() { return currentId; },
    fill: (vals) => { Object.keys(vals).forEach(k => { const el = $(k); if (el) el.value = vals[k]; }); },
    saveNote: () => $('saveNoteBtn').click(),
    pickTag: (tag) => { $('noteTag').value = tag; fillNoteText(); },
    status: (id) => ($(id) ? $(id).textContent : '')
  };
  return api;
}
