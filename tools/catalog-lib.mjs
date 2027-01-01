/**
 * منطق بناء الكتالوج، منفصل عن Firestore وعن الشبكة عشان يتجرّب لوحده.
 *
 * الربط بين الإصدار والتطبيق حاجة واحدة بس: بادئة الـtag.
 * tag بيبدأ بـ`<البادئة>-` هو بتاع التطبيق ده، وأي tag تاني بيتجاهل
 * حتى لو كان في نفس الريبو. البادئة من `tagPrefix` في مستند التطبيق،
 * ولو مش موجودة بنستخدم الـslug.
 */

const APK = /\.apk$/i;
const VC = /vc(\d+)/i;

/* tag → { versionName } أو { error } أو null لو مش بتاع التطبيق ده */
export function readTag(tag, prefix) {
  const p = String(prefix || '').trim();
  const t = String(tag || '').trim();
  if (!p || !t) return null;
  if (t.slice(0, p.length + 1).toLowerCase() !== (p + '-').toLowerCase()) return null;
  const rest = t.slice(p.length + 1);
  const m = /^v?(\d+(?:\.\d+)*)$/.exec(rest);
  if (!m) return { error: 'الـtag مش مفهوم بعد البادئة: «' + rest + '»' };
  return { versionName: m[1] };
}

/* أول ملف APK، وبنفضّل اللي في اسمه رقم بناء */
function pickApk(assets) {
  const list = (assets || []).filter(a => a && APK.test(a.name || ''));
  if (!list.length) return null;
  return list.find(a => VC.test(a.name)) || list[0];
}

export function collectReleases(releases, prefix, knownPrefixes) {
  const rows = [];
  const warnings = [];
  const others = (knownPrefixes || []).filter(p => p && p !== prefix);

  for (const r of releases || []) {
    if (!r || r.draft) continue;
    const tag = r.tag_name;
    const parsed = readTag(tag, prefix);

    /* مش بتاع التطبيق ده: يا بتاع تطبيق تاني في نفس الريبو، يا مش معروف
       (المش معروف بيتحسب مرة واحدة على مستوى الريبو في buildCatalog) */
    if (!parsed) continue;
    if (parsed.error) {
      warnings.push({ kind: 'tag', tag, message: parsed.error });
      continue;
    }

    const apk = pickApk(r.assets);
    const codeMatch = apk ? VC.exec(apk.name) : null;
    const row = {
      tag,
      versionName: parsed.versionName,
      versionCode: codeMatch ? Number(codeMatch[1]) : null,
      publishedAt: r.published_at || r.created_at || null,
      assetName: apk ? apk.name : null,
      sizeBytes: apk ? apk.size : null,
      downloadUrl: apk ? apk.browser_download_url : null,
      releaseUrl: r.html_url || null
    };
    if (!apk) row.fileMissing = true;
    rows.push(row);
  }

  rows.sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
  return { rows, warnings };
}

/**
 * apps: مستندات التطبيقات من Firestore (زي ما هي)
 * getNotes(appId): بيرجّع map من tag → { noteAr }
 * fetchJson(url): بيرجّع JSON من GitHub API
 */
export async function buildCatalog({ apps, getNotes, fetchJson, apiBase = 'https://api.github.com', perPage = 30 }) {
  const warnings = [];
  const cache = {};
  const known = (apps || []).map(a => String(a.tagPrefix || a.slug || a.id));
  const out = [];

  for (const source of apps || []) {
    const app = Object.assign({}, source);
    const prefix = String(app.tagPrefix || app.slug || app.id);
    let rows = [];

    if (app.repo) {
      let rels = cache[app.repo];
      if (rels === undefined) {
        try {
          rels = await fetchJson(`${apiBase}/repos/${app.repo}/releases?per_page=${perPage}`);
          cache[app.repo] = Array.isArray(rels) ? rels : [];
          /* tag مش معروف: بيتحسب مرة واحدة للريبو، مش مرة لكل تطبيق */
          const unknown = cache[app.repo]
            .filter(r => r && !r.draft && !known.some(p => readTag(r.tag_name, p)))
            .map(r => r.tag_name);
          unknown.forEach(tag => warnings.push({
            repo: app.repo, kind: 'tag', tag,
            message: 'tag مش معروف ولا بيتطابق مع أي تطبيق، اتجاهل'
          }));
        } catch (e) {
          warnings.push({ app: app.id, kind: 'repo', message: String((e && e.message) || e) });
          rels = null;
          cache[app.repo] = null;
        }
      }
      if (Array.isArray(rels)) {
        const res = collectReleases(rels, prefix, known);
        rows = res.rows;
        res.warnings.forEach(w => warnings.push(Object.assign({ app: app.id }, w)));
      }
    }

    const notes = (getNotes && getNotes(app.id)) || {};
    rows = rows.map(r => {
      const n = notes[r.tag] || notes[String(r.tag).replace(/\//g, '_')];
      if (n && n.noteAr) r.notesAr = n.noteAr;
      return r;
    });

    app.releases = rows;

    const current = rows.find(r => r.downloadUrl);
    if (current) {
      app.currentVersionName = current.versionName;
      app.currentVersionCode = current.versionCode;
      app.sizeBytes = current.sizeBytes;
      app.downloadUrl = current.downloadUrl;
      app.updatedAt = current.publishedAt;
    } else {
      delete app.currentVersionName;
      delete app.currentVersionCode;
      delete app.sizeBytes;
      delete app.downloadUrl;
    }

    out.push(app);
  }

  return { apps: out, warnings };
}
