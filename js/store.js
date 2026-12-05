// Local-first record store with optional Supabase sync (plain fetch, no libraries).
// Conflicts are resolved per record: the last device to sync a change wins.
export function createStore({ storage, config = {}, fetchFn = (...a) => fetch(...a), key = 'kookora', onChange = () => {} }) {
  const load = () => { try { return JSON.parse(storage.getItem(key)) || {}; } catch { return {}; } };
  const state = { records: {}, dirty: {}, session: null, ...load() };
  let counter = Date.now();
  const save = () => storage.setItem(key, JSON.stringify(state));
  const keyOf = (c, id) => `${c}/${id}`;
  const remote = !!(config.url && config.anonKey);

  const api = {
    remote,
    get signedIn() { return !!state.session; },
    get pending() { return Object.keys(state.dirty).length; },
    get(c, id) { const r = state.records[keyOf(c, id)]; return r && !r.deleted ? r.data : undefined; },
    all(c) { return Object.values(state.records).filter((r) => r.collection === c && !r.deleted).map((r) => r.data); },
    put(c, id, data) { write(c, id, data, false); },
    remove(c, id) { if (state.records[keyOf(c, id)]) write(c, id, null, true); },
    export() { return JSON.stringify(Object.values(state.records).filter((r) => !r.deleted), null, 1); },
    import(json) {
      const rows = JSON.parse(json);
      if (!Array.isArray(rows) || !rows.every((r) => r.collection && r.id)) throw new Error('This is not a Kookora backup.');
      rows.forEach((r) => write(r.collection, r.id, r.data, false));
    },
    async signIn(email, password) { await auth('password', { email, password }); await api.sync(); },
    signOut() { state.session = null; save(); },
    sync,
  };

  function write(collection, id, data, deleted) {
    const k = keyOf(collection, id);
    state.records[k] = { collection, id, data, deleted };
    state.dirty[k] = ++counter;
    save(); onChange();
  }

  async function auth(grant, body) {
    const res = await fetchFn(`${config.url}/auth/v1/token?grant_type=${grant}`, {
      method: 'POST', headers: { apikey: config.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (!res.ok) {
      if (grant === 'refresh_token' && res.status < 500) { state.session = null; save(); }
      throw new Error(grant === 'password' ? 'Sign-in failed. Check email and password.' : 'Please sign in again.');
    }
    const j = await res.json();
    state.session = { access: j.access_token, refresh: j.refresh_token, expires: Date.now() + j.expires_in * 1000, user: j.user.id };
    save();
  }

  async function rest(path, opts = {}) {
    if (state.session.expires - Date.now() < 60000) await auth('refresh_token', { refresh_token: state.session.refresh });
    const res = await fetchFn(`${config.url}/rest/v1/${path}`, {
      ...opts,
      headers: { apikey: config.anonKey, Authorization: `Bearer ${state.session.access}`, 'Content-Type': 'application/json', ...opts.headers },
    });
    if (!res.ok) throw new Error(`Sync failed (${res.status}).`);
    return res;
  }

  let running = null;
  function sync() {
    if (!remote || !state.session) return Promise.resolve(false);
    return (running ||= run().finally(() => { running = null; }));
  }
  async function run() {
    const sent = { ...state.dirty };
    const rows = Object.keys(sent).map((k) => ({ ...state.records[k], user_id: state.session.user }));
    if (rows.length) {
      await rest('records?on_conflict=user_id,collection,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(rows) });
      for (const [k, v] of Object.entries(sent)) if (state.dirty[k] === v) delete state.dirty[k];
    }
    let changed = false;
    for (let from = 0; ; from += 1000) {
      const res = await rest(`records?select=collection,id,data,deleted&order=collection,id&limit=1000&offset=${from}`);
      const page = await res.json();
      for (const r of page) {
        const k = keyOf(r.collection, r.id);
        if (state.dirty[k]) continue; // newer local edit: push it next time
        if (JSON.stringify(state.records[k]?.data) !== JSON.stringify(r.data) || !!state.records[k]?.deleted !== r.deleted) changed = true;
        state.records[k] = r;
      }
      if (page.length < 1000) break;
    }
    save();
    if (changed) onChange('remote');
    return true;
  }
  return api;
}
