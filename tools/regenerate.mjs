/**
 * بيبني الكتالوج من حاجتين: بيانات التطبيقات والملاحظات من Firestore،
 * والإصدارات من GitHub Releases. الناتج هو data/catalog.json
 * (اللقطة اللي الموقع بيرندر منها، ومفيش أي توكن في المتصفح).
 *
 * بيشتغل بمفتاح خدمة في GitHub Actions. مابيكتبش أي حاجة على GitHub،
 * ومايعملش أي Release: بيقرا اللي موجود بس.
 *
 * المنطق نفسه في catalog-lib.mjs، وده الغلاف اللي بيوصله Firestore والشبكة.
 */
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { buildCatalog } from './catalog-lib.mjs';

const SA = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!SA) { console.error('FIREBASE_SERVICE_ACCOUNT مش موجود'); process.exit(1); }

const GH_TOKEN = process.env.GITHUB_TOKEN || '';
if (!GH_TOKEN) { console.error('GITHUB_TOKEN مش موجود'); process.exit(1); }

const OUT = 'data/catalog.json';

initializeApp({ credential: cert(JSON.parse(SA)) });
const db = getFirestore();

async function fetchJson(url) {
  const r = await fetch(url, {
    headers: {
      Authorization: `Bearer ${GH_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    }
  });
  if (!r.ok) throw new Error(url + ' → ' + r.status);
  return r.json();
}

const snap = await db.collection('apps').orderBy('order').get();
const apps = snap.docs.map(d => Object.assign({ id: d.id }, d.data() || {}));

const notesCache = {};
const getNotes = (appId) => notesCache[appId] || {};

for (const app of apps) {
  const ns = await db.collection('apps').doc(app.id).collection('release_notes').get();
  const map = {};
  ns.docs.forEach(d => { map[d.id] = d.data() || {}; });
  notesCache[app.id] = map;
}

const { apps: built, warnings } = await buildCatalog({ apps, getNotes, fetchJson });

if (warnings.length) {
  for (const w of warnings) {
    console.error('تحذير [' + (w.app || '-') + '] ' + (w.tag ? w.tag + ': ' : '') + w.message);
  }
}

const out = {
  generatedAt: new Date().toISOString(),
  note: 'لقطة مولّدة: بيانات التطبيقات من Firestore، والإصدارات من GitHub Releases. متعدّلش الملف ده بإيدك.',
  warnings,
  apps: built
};

const next = JSON.stringify(out, null, 2) + '\n';
const prev = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
const sameAs = (o) => JSON.stringify({ ...o, generatedAt: null });
if (prev && sameAs(JSON.parse(prev)) === sameAs(out)) {
  console.log('مفيش تغيير في الكتالوج');
} else {
  writeFileSync(OUT, next);
  console.log('اللقطة اتحدّثت: ' + built.length + ' تطبيق، ' + warnings.length + ' تحذير');
}
