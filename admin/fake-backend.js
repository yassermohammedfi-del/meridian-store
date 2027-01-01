/* =========================================================================
   Backend تجريبي بالكامل في الذاكرة، للعرض والاختبار بس.
   مابيلمسش فايربيز ولا بينشر أي حاجة. الصفحة اللي بتستخدمه هي preview.html.
   ========================================================================= */
const seedApps = () => ([
  {
    id: 'loadly', slug: 'loadly', nameAr: 'Loadly', nameEn: 'Loadly',
    taglineAr: 'انسخ الرابط، Loadly هيحمّله',
    descriptionAr: 'تطبيق أندرويد بيقرا آخر رابط نسخته ويسألك تحمّله فيديو ولا صوت، مع مشغل موسيقى ومكتبة فيديوهات. بتدخل بجوجل مرة واحدة، وبعدها كل حاجة تحمّلها بتفضل مربوطة بحسابك.',
    icon: 'assets/icons/loadly-mark-onpage-512.png',
    iconCard: 'assets/icons/loadly-card-512.png',
    screenshots: [
      'https://yassermohammedfi-del.github.io/loadly/promo-1.webp',
      'https://yassermohammedfi-del.github.io/loadly/promo-2.webp'
    ],
    tagPrefix: 'loadly',
    repo: 'yassermohammedfi-del/loadly',
    pageUrl: 'https://yassermohammedfi-del.github.io/loadly/',
    minAndroid: '7', status: 'live', order: 1, updatedAt: '2027-01-01T01:52:50Z'
  },
  {
    id: 'lumen', slug: 'lumen', nameAr: 'Lumen', nameEn: 'Lumen', taglineAr: 'قريب',
    descriptionAr: '', icon: null, screenshots: [], repo: null, pageUrl: null,
    minAndroid: null, status: 'soon', order: 2, updatedAt: null
  },
  {
    id: 'lamma', slug: 'lamma', nameAr: 'لَمّة', nameEn: 'Lamma', taglineAr: 'قريب',
    descriptionAr: '', icon: null, screenshots: [], repo: null, pageUrl: null,
    minAndroid: null, status: 'soon', order: 3, updatedAt: null
  }
]);

export function fakeBackend({ role = 'owner', email = 'owner@example.com' } = {}) {
  let apps = seedApps();
  let ratings = {
    loadly: [
      { uid: 'u1', stars: 5, name: 'محمود', review: 'أسرع من أي حاجة جربتها في الحكاية دي.', updatedAt: '2027-01-01T10:20:00Z' },
      { uid: 'u2', stars: 4, name: '', review: 'شغال تمام، بس نفسي في تحميل playlist كاملة.', updatedAt: '2026-12-30T18:02:00Z' }
    ]
  };
  /* الملاحظات بس. الإصدارات نفسها بتيجي من اللقطة اللي في data/catalog.json،
     زي ما بتحصل في اللوحة الحقيقية. */
  let notes = {
    loadly: {
      'loadly-v1.1.9': { noteAr: 'الإصدار الحالي على الموقع.', updatedAt: '2027-01-01T01:52:50Z', updatedBy: email }
    }
  };
  let configs = { loadly: { enabled: true, message: '', minVersionCode: 24, banner: '' } };
  let history = [{ field: 'minVersionCode', from: 22, to: 24, by: email, at: '2027-01-01T00:20:00Z' }];
  const wait = (ms = 60) => new Promise(r => setTimeout(r, ms));
  const watchers = { app: {}, rel: {}, cfg: {} };
  const notify = (kind, id) => (watchers[kind][id] || []).forEach(fn => { try { fn(); } catch (e) {} });

  return {
    async signIn() { /* في النسخة التجريبية الدخول تلقائي */ },
    async signOut() {},
    onAuth(cb) {
      if (role === 'none') { setTimeout(() => cb({ status: 'denied', email: 'someone@example.com' }), 10); }
      else { setTimeout(() => cb({ status: 'ok', email, role }), 10); }
      return () => {};
    },
    async listApps() { await wait(); return apps.slice().sort((a, b) => a.order - b.order); },
    watchApp(id, cb) {
      const push = () => cb(apps.find(a => a.id === id));
      (watchers.app[id] = watchers.app[id] || []).push(push);
      setTimeout(push, 10);
      return () => { watchers.app[id] = (watchers.app[id] || []).filter(f => f !== push); };
    },
    watchNotes(id, cb) {
      const push = () => cb(Object.assign({}, notes[id] || {}));
      (watchers.rel[id] = watchers.rel[id] || []).push(push);
      setTimeout(push, 10);
      return () => { watchers.rel[id] = (watchers.rel[id] || []).filter(f => f !== push); };
    },
    watchConfig(id, cb) {
      const push = () => cb(configs[id] || {});
      (watchers.cfg[id] = watchers.cfg[id] || []).push(push);
      setTimeout(push, 10);
      return () => { watchers.cfg[id] = (watchers.cfg[id] || []).filter(f => f !== push); };
    },
    async saveApp(id, data) { await wait(); apps = apps.map(a => a.id === id ? Object.assign({}, a, data) : a); notify('app', id); },
    async saveNote(appId, tag, row) {
      await wait(120);
      notes[appId] = Object.assign({}, notes[appId] || {});
      notes[appId][tag] = row;
      notify('rel', appId);
    },
    async saveConfig(id, data) { await wait(); configs[id] = Object.assign({}, configs[id] || {}, data); notify('cfg', id); },
    async logChange(field, from, to) {
      history = [{ field, from, to, by: email, at: new Date().toISOString() }].concat(history);
    },

    /* تقييمات تجريبية في الذاكرة، عشان تتفرج على الشكل والمسح من غير فايربيز. */
    watchRatings(appId, cb) {
      const rows = ratings[appId] || [];
      cb(rows.map(r => Object.assign({}, r)));
      return () => {};
    },

    async deleteRating(appId, uid) {
      ratings[appId] = (ratings[appId] || []).filter(r => r.uid !== uid);
    },

    async listHistory() { await wait(); return history.slice(0, 12); }
  };
}
