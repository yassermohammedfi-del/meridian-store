/* المحوّل الحقيقي: Firebase Auth + Firestore. ده اللي بيشتغل على اللوحة المنشورة. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import * as fs from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

export function firebaseBackend(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = fs.getFirestore(app);
  const cfgRef = (id) => id === 'loadly' ? fs.doc(db, 'config', 'global') : fs.doc(db, 'apps', id, 'config', 'main');
  let me = null;

  return {
    signIn: () => signInWithPopup(auth, new GoogleAuthProvider()),
    signOut: () => signOut(auth),

    onAuth(cb) {
      return onAuthStateChanged(auth, async (user) => {
        if (!user) { me = null; return cb({ status: 'signed-out' }); }
        const email = (user.email || '').toLowerCase();
        try {
          const s = await fs.getDoc(fs.doc(db, 'admins', email));
          if (!s.exists()) {
            cb({ status: 'denied', email });
            try { await signOut(auth); } catch (e) {}
            return;
          }
          me = email;
          cb({ status: 'ok', email, role: s.data().role || 'viewer' });
        } catch (e) {
          cb({ status: 'denied', email, error: e.code });
        }
      });
    },

    async listApps() {
      const s = await fs.getDocs(fs.query(fs.collection(db, 'apps'), fs.orderBy('order')));
      return s.docs.map(d => Object.assign({ id: d.id }, d.data()));
    },
    watchApp(id, cb, err) {
      return fs.onSnapshot(fs.doc(db, 'apps', id), (s) => { if (s.exists()) cb(Object.assign({ id }, s.data())); }, err);
    },
    /* الملاحظات بس هي اللي في فايربيز. الإصدارات نفسها من GitHub Releases
       وبتتجاب في الـAction، مش من المتصفح: مفيش توكن هنا. */
    watchNotes(id, cb, err) {
      return fs.onSnapshot(fs.collection(db, 'apps', id, 'release_notes'), (s) => {
        const map = {};
        s.docs.forEach(d => { map[d.id] = d.data() || {}; });
        cb(map);
      }, err);
    },
    watchConfig(id, cb, err) {
      return fs.onSnapshot(cfgRef(id), (s) => cb(s.exists() ? s.data() : {}), err);
    },

    async saveApp(id, data) { await fs.setDoc(fs.doc(db, 'apps', id), data, { merge: true }); },

    /* بتضيف العربي لإصدار موجود على GitHub. مفيش دالة هنا بتعمل إصدار. */
    async saveNote(appId, tag, row) {
      const docId = String(tag).replace(/\//g, '_');
      await fs.setDoc(fs.doc(db, 'apps', appId, 'release_notes', docId), row, { merge: true });
    },

    async saveConfig(id, data) { await fs.setDoc(cfgRef(id), data, { merge: true }); },

    async logChange(field, from, to) {
      try {
        await fs.addDoc(fs.collection(db, 'config_history'), {
          at: fs.serverTimestamp(), field,
          from: from == null ? null : from, to: to == null ? null : to, by: me
        });
      } catch (e) { /* السجل مش حرج: التغيير نفسه اتحفظ */ }
    },

    async listHistory() {
      const s = await fs.getDocs(fs.query(fs.collection(db, 'config_history'), fs.orderBy('at', 'desc'), fs.limit(12)));
      return s.docs.map(d => d.data());
    }
  };
}
