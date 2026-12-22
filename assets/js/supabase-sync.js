/**
 * NEXUS ULTIMATE – Supabase Cloud Sync, Auth, Realtime & Storage Service (supabase-sync.js)
 *
 * Güvenlik:
 *  - Kaynak kodunda hiçbir API anahtarı saklanmaz.
 *  - Kullanıcı yalnızca istemci tarafında güvenli olan Public Anon / Publishable Key ve Project URL girer.
 *  - Tüm veri erişimi PostgreSQL RLS (auth.uid() = user_id) ile korunur.
 *  - Yapılandırılmamışsa uygulama yerel IndexedDB modunda sorunsuz çalışmaya devam eder.
 */
(function (global) {
  'use strict';

  const SESSION_KEY = 'nexus_supabase_session_v1';
  let realtimeSocket = null;
  let realtimeHeartbeat = null;

  function getConfig() {
    const url = (SettingsStore.get('supabaseUrl') || '').trim().replace(/\/+$/, '');
    const anonKey = (SettingsStore.get('supabaseAnonKey') || '').trim();
    return { url, anonKey, configured: Boolean(url && anonKey) };
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setSession(session) {
    try {
      if (!session) localStorage.removeItem(SESSION_KEY);
      else localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {}
  }

  function authHeaders(extra = {}) {
    const { anonKey } = getConfig();
    const session = getSession();
    const headers = {
      apikey: anonKey,
      'Content-Type': 'application/json',
      ...extra
    };
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    } else if (anonKey) {
      headers.Authorization = `Bearer ${anonKey}`;
    }
    return headers;
  }

  async function signUp(email, password) {
    const { url, configured } = getConfig();
    if (!configured) throw new Error('Önce Supabase URL ve Public Anon Key girin.');
    const res = await fetch(`${url}/auth/v1/signup`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.msg || data.error_description || 'Kayıt başarısız.');
    if (data.access_token) setSession(data);
    return data;
  }

  async function signIn(email, password) {
    const { url, configured } = getConfig();
    if (!configured) throw new Error('Önce Supabase URL ve Public Anon Key girin.');
    const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error_description || data.msg || 'Giriş başarısız.');
    setSession(data);
    connectRealtime();
    return data;
  }

  async function signOut() {
    const { url, configured } = getConfig();
    const session = getSession();
    disconnectRealtime();
    if (configured && session?.access_token) {
      try {
        await fetch(`${url}/auth/v1/logout`, { method: 'POST', headers: authHeaders() });
      } catch {}
    }
    setSession(null);
  }

  async function pushLocalToCloud() {
    const { url, configured } = getConfig();
    const session = getSession();
    if (!configured || !session?.user?.id) throw new Error('Önce Supabase oturumu açın.');

    const exported = await NexusDB.exportAll();
    const rows = [];
    for (const [storeName, list] of Object.entries(exported.data)) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        rows.push({
          id: item.id,
          user_id: session.user.id,
          store_name: storeName,
          payload: item,
          updated_at: item.updatedAt || new Date().toISOString()
        });
      }
    }
    if (!rows.length) return 0;

    const res = await fetch(`${url}/rest/v1/nexus_records?on_conflict=user_id,store_name,id`, {
      method: 'POST',
      headers: authHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(rows)
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Buluta yükleme hatası (${res.status}): ${txt.slice(0, 140)}`);
    }
    return rows.length;
  }

  async function pullCloudToLocal() {
    const { url, configured } = getConfig();
    const session = getSession();
    if (!configured || !session?.user?.id) throw new Error('Önce Supabase oturumu açın.');

    const res = await fetch(`${url}/rest/v1/nexus_records?select=store_name,payload&user_id=eq.${encodeURIComponent(session.user.id)}`, {
      headers: authHeaders()
    });
    if (!res.ok) throw new Error(`Buluttan indirme hatası (${res.status})`);
    const rows = await res.json();

    const grouped = {};
    for (const st of NexusDB.STORES) grouped[st] = [];
    for (const row of rows) {
      if (row.store_name && row.payload && grouped[row.store_name]) {
        grouped[row.store_name].push(row.payload);
      }
    }
    await NexusDB.importAll({ data: grouped }, { mode: 'replace' });
    return rows.length;
  }

  async function uploadDocumentFile(file) {
    const { url, configured } = getConfig();
    const session = getSession();
    if (!configured || !session?.user?.id) throw new Error('Supabase Storage için oturum açın.');
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectPath = `${session.user.id}/${Date.now()}_${safeName}`;
    const res = await fetch(`${url}/storage/v1/object/nexus-documents/${objectPath}`, {
      method: 'POST',
      headers: {
        apikey: getConfig().anonKey,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': file.type || 'application/octet-stream'
      },
      body: file
    });
    if (!res.ok) throw new Error(`Storage yükleme hatası (${res.status})`);
    return objectPath;
  }

  function connectRealtime() {
    const { url, anonKey, configured } = getConfig();
    const session = getSession();
    if (!configured || !session?.access_token || realtimeSocket) return;

    try {
      const wsUrl = url.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:') +
        `/realtime/v1/websocket?apikey=${encodeURIComponent(anonKey)}&vsn=1.0.0`;
      realtimeSocket = new WebSocket(wsUrl);
      realtimeSocket.onopen = () => {
        realtimeSocket.send(JSON.stringify({
          topic: 'realtime:public:nexus_records',
          event: 'phx_join',
          payload: { access_token: session.access_token },
          ref: '1'
        }));
        realtimeHeartbeat = setInterval(() => {
          if (realtimeSocket?.readyState === 1) {
            realtimeSocket.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: 'hb' }));
          }
        }, 25000);
      };
      realtimeSocket.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data);
          if (parsed.event === 'INSERT' || parsed.event === 'UPDATE' || parsed.event === 'DELETE') {
            global.NexusApp?.toast('Bulut senkronizasyonu: Uzak değişiklik algılandı.', 'info');
          }
        } catch {}
      };
      realtimeSocket.onclose = () => disconnectRealtime();
    } catch {}
  }

  function disconnectRealtime() {
    if (realtimeHeartbeat) clearInterval(realtimeHeartbeat);
    realtimeHeartbeat = null;
    if (realtimeSocket) {
      try { realtimeSocket.close(); } catch {}
      realtimeSocket = null;
    }
  }

  global.NexusSupabase = {
    getConfig,
    getSession,
    signUp,
    signIn,
    signOut,
    pushLocalToCloud,
    pullCloudToLocal,
    uploadDocumentFile,
    connectRealtime,
    disconnectRealtime
  };
})(window);
