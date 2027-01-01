/**
 * اختبار محلي للمولّد: تلات تطبيقات في ريبو واحد، tags ببادئات،
 * وملف APK واحد في كل Release. مابيتصلش بـGitHub ولا بـFirebase:
 * بيستخدم نفس buildCatalog اللي الـAction بيستخدمه، ببيانات ثابتة.
 *
 *   node tools/fixture-test.mjs
 */
import { buildCatalog } from './catalog-lib.mjs';

const REPO = 'meridian/apps';

const apps = [
  { id: 'loadly', slug: 'loadly', tagPrefix: 'loadly', repo: REPO, status: 'live', order: 1 },
  { id: 'lumen', slug: 'lumen', tagPrefix: 'lumen', repo: REPO, status: 'live', order: 2 },
  { id: 'lamma', slug: 'lamma', tagPrefix: 'lamma', repo: REPO, status: 'live', order: 3 }
];

const asset = (name, size) => ({
  name, size, state: 'uploaded',
  browser_download_url: 'https://github.com/' + REPO + '/releases/download/x/' + name
});
const rel = (tag, name, size, when, extra = {}) => ({
  tag_name: tag, published_at: when, html_url: 'https://github.com/' + REPO + '/releases/tag/' + tag,
  assets: name ? [asset(name, size)] : [], draft: false, ...extra
});

/* ريبو واحد، إصدارات التلات تطبيقات متداخلة، وواحد غريب، وواحد مش مفهوم، وواحد draft */
const releases = [
  rel('loadly-v1.1.9', 'Loadly-1.1.9-vc26.apk', 8321661, '2027-01-01T01:52:50Z'),
  rel('lumen-v1.5', 'Lumen-1.5-vc6.apk', 821173, '2027-01-02T10:00:00Z'),
  rel('lamma-v1.2', 'Lamma-1.2-vc3.apk', 250422, '2027-01-03T09:30:00Z'),
  rel('v0.9-legacy', 'Old-0.9-vc9.apk', 111111, '2026-12-01T00:00:00Z'),
  rel('loadly-latest', 'Whatever-vc99.apk', 999, '2027-01-04T00:00:00Z'),
  rel('lumen-v1.6', 'Lumen-1.6-vc7.apk', 900000, '2027-01-05T00:00:00Z', { draft: true })
];

const notes = {
  loadly: { 'loadly-v1.1.9': { noteAr: 'الإصدار الحالي.' } },
  lumen: {},
  lamma: {}
};

let calls = 0;
const fetchJson = async (url) => {
  calls++;
  if (!url.includes('/repos/' + REPO + '/releases')) throw new Error('URL غير متوقع: ' + url);
  return releases;
};

const { apps: built, warnings } = await buildCatalog({ apps, getNotes: (id) => notes[id], fetchJson });

const fail = [];
const expect = (cond, msg) => { if (!cond) fail.push(msg); };

for (const app of built) {
  console.log('\n== ' + app.id + '  (tagPrefix: ' + (app.tagPrefix || app.slug) + ')');
  expect(app.releases.length === 1, app.id + ': عدد الإصدارات ' + app.releases.length + ' بدل 1');
  for (const r of app.releases) {
    console.log('   tag=' + r.tag + '  version=' + r.versionName + '  build=' + r.versionCode +
      '  size=' + r.sizeBytes + '  file=' + r.assetName);
    console.log('   url=' + r.downloadUrl);
    expect(String(r.tag).startsWith(app.id + '-'), app.id + ': خد tag بتاع حد تاني: ' + r.tag);
    expect(r.versionName === { loadly: '1.1.9', lumen: '1.5', lamma: '1.2' }[app.id],
      app.id + ': versionName غلط: ' + r.versionName);
  }
  console.log('   current: version=' + app.currentVersionName + '  build=' + app.currentVersionCode + '  size=' + app.sizeBytes + '  url=' + app.downloadUrl);
}

console.log('\n== warnings');
warnings.forEach(w => console.log('   [' + (w.app || '-') + '] ' + (w.tag || '') + ' → ' + w.message));
expect(warnings.length === 2, 'عدد التحذيرات ' + warnings.length + ' بدل 2');
expect(warnings.some(w => w.tag === 'loadly-latest'), 'مفيش تحذير على loadly-latest');
expect(warnings.some(w => w.tag === 'v0.9-legacy'), 'مفيش تحذير على v0.9-legacy');
expect(calls === 1, 'طلبات GitHub: ' + calls + ' بدل 1 (المفروض الريبو يتقرا مرة)');

if (fail.length) {
  console.error('\nفشل:\n- ' + fail.join('\n- '));
  process.exit(1);
}
console.log('\nالاختبار عدّى: كل تطبيق خد إصداره هو، والغريب اتجاهل، والـdraft اتجاهل.');
