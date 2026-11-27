'use strict';
/* Optional cloud sync via Supabase (Postgres + Auth + Storage). Inactive unless config.js is filled in. */
const Cloud = (() => {
  const cfg = window.LEARNSPHERE_CLOUD || {};
  const on = !!(cfg.url && cfg.key && window.supabase);
  let sb, uid = null, email = '', base = null, timer = null, dirty = false, busy = false;
  const LABEL = {saving: '☁ Saving…', synced: '☁ Synced', error: '☁ Offline – will retry', conflict: '☁ Conflict'};
  const ui = s => { const el = document.getElementById('sync'); if (!el) return; el.hidden = !on || !uid; el.textContent = LABEL[s] || ''; el.dataset.s = s; };
  const api = {onPulled: () => {}};

  async function remoteTs() { const {data, error} = await sb.from('app_data').select('updated_at').eq('user_id', uid).maybeSingle(); if (error) throw error; return data && data.updated_at; }
  async function pull() {
    const {data, error} = await sb.from('app_data').select('data,updated_at').eq('user_id', uid).maybeSingle(); if (error) throw error;
    if (data) { Store.replace(data.data); base = data.updated_at; dirty = false; ui('synced'); }
    else { base = null; if (Store.hasData()) await push(); }   // first sign-in: upload what is already on this device
  }
  async function push() {
    if (!uid || busy) return; busy = true; ui('saving');
    try {
      const ts = new Date().toISOString(), row = {data: Store.getData(), updated_at: ts};
      const res = base === null ? await sb.from('app_data').insert({user_id: uid, ...row}).select('updated_at')
                                : await sb.from('app_data').update(row).eq('user_id', uid).eq('updated_at', base).select('updated_at');
      if (res.error && res.error.code !== '23505') throw res.error;
      if (res.error || !res.data.length) { busy = false; return conflict(); }
      base = res.data[0].updated_at; dirty = false; ui('synced');
    } catch (e) { console.error(e); ui('error'); } finally { busy = false; }
  }
  async function conflict() {
    ui('conflict');
    if (confirm('Your cloud data was changed on another device.\n\nOK = load the cloud version (unsynced edits on this device are lost)\nCancel = overwrite the cloud with this device’s data')) { await pull(); api.onPulled(); }
    else { base = await remoteTs(); await push(); }
  }
  const schedule = () => { dirty = true; clearTimeout(timer); timer = setTimeout(push, 1200); ui('saving'); };
  function connect(user) {
    uid = user.id; email = user.email || ''; const B = 'materials', path = n => `${uid}/${n}`;
    Object.assign(Store.hooks, {onSave: schedule,
      putFile: async (n, blob) => { const {error} = await sb.storage.from(B).upload(path(n), blob, {upsert: true, contentType: blob.type || 'application/octet-stream'}); if (error) throw error; },
      getFile: async n => { const {data, error} = await sb.storage.from(B).download(path(n)); if (error) throw error; return data; },
      delFile: async n => { await sb.storage.from(B).remove([path(n)]); },
      clearFiles: async () => { const {data} = await sb.storage.from(B).list(uid, {limit: 1000}); if (data && data.length) await sb.storage.from(B).remove(data.map(f => path(f.name))); }});
  }
  api.enabled = () => on;
  api.email = () => email;
  api.init = async () => {
    if (!on) return 'local';
    sb = window.supabase.createClient(cfg.url, cfg.key);
    const {data} = await sb.auth.getSession();
    if (!data.session) return 'login';
    connect(data.session.user); await pull(); return 'ready';
  };
  api.signIn = async (mail, pw) => {
    const {data, error} = await sb.auth.signInWithPassword({email: mail, password: pw}); if (error) throw error;
    connect(data.user); await pull();
  };
  api.signOut = async () => { await sb.auth.signOut(); await Store.wipeLocal(); location.reload(); };
  addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  addEventListener('online', () => dirty && push());
  document.addEventListener('visibilitychange', async () => { if (!on || !uid || dirty || document.hidden) return;
    try { const ts = await remoteTs(); if (ts && ts !== base) { await pull(); api.onPulled(); } } catch {} });
  return api;
})();
