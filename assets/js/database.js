/**
 * NEXUS – Data Access Layer (database.js)
 *
 * Modüler adaptör mimarisi:
 *  - IndexedDBAdapter (v1 aktif): Tarayıcıda kalıcı depolama.
 *  - RemoteApiAdapter (gelecek): C# ASP.NET Core Web API veya Supabase için hazır arayüz.
 *
 * Küçük kullanıcı ayarları LocalStorage'da (SettingsStore),
 * tüm uygulama verileri IndexedDB'de saklanır.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'NexusLifeDB';
  const DB_VERSION = 1;
  const SETTINGS_KEY = 'nexus_settings_v1';
  const WEATHER_CACHE_KEY = 'nexus_weather_cache_v1';

  const STORES = [
    'transactions',
    'categories',
    'budgets',
    'debts',
    'savingsGoals',
    'tasks',
    'events',
    'shopping',
    'inventory',
    'serviceRecords',
    'vehicles',
    'vehicleLogs',
    'notes',
    'reminders',
    'customWidgets',
    'devices',
    'documents'
  ];

  const DEFAULT_WIDGET_ORDER = [
    'hero',
    'weather',
    'provinces',
    'summary',
    'finance',
    'tasks',
    'events',
    'reminders',
    'shopping',
    'notes',
    'custom'
  ];

  const DEFAULT_SETTINGS = {
    userName: 'Kaan',
    currency: 'TRY',
    currencySymbol: '₺',
    city: 'İstanbul',
    latitude: 41.0082,
    longitude: 28.9784,
    colorMode: 'dark',
    accentTheme: 'cyan',
    reducedMotion: false,
    uiScale: 'auto',
    widgetOrder: DEFAULT_WIDGET_ORDER.slice(),
    hiddenWidgets: [],
    seeded: false,
    demoActive: false,
    tvShowSeconds: true,
    tvPixelShift: true,
    showNewsTicker: true,
    newsCategory: 'gundem',
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    gmailClientId: '',
    supabaseUrl: '',
    supabaseAnonKey: '',
    bridgeUrl: 'http://localhost:8787',
    apiBaseUrl: '',
    sidebarCollapsed: false
  };

  /* ---------------- Yardımcı Tarih Fonksiyonları ---------------- */
  function isoDateOffset(days = 0) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function isoMonthOffset(months = 0, day = 15) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + months);
    const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const safeDay = Math.min(day, maxDay);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(safeDay).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }

  function uid(prefix = 'nx') {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return `${prefix}_${global.crypto.randomUUID().slice(0, 12)}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  /* ---------------- LocalStorage: Küçük Ayarlar ---------------- */
  const SettingsStore = {
    getAll() {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (!raw) return { ...DEFAULT_SETTINGS, widgetOrder: DEFAULT_WIDGET_ORDER.slice(), hiddenWidgets: [] };
        const parsed = JSON.parse(raw);
        const merged = { ...DEFAULT_SETTINGS, ...parsed };
        // Yeni widget eklendiyse sıranın sonuna ekle
        if (!Array.isArray(merged.widgetOrder)) merged.widgetOrder = DEFAULT_WIDGET_ORDER.slice();
        DEFAULT_WIDGET_ORDER.forEach((w) => {
          if (!merged.widgetOrder.includes(w)) merged.widgetOrder.push(w);
        });
        merged.widgetOrder = merged.widgetOrder.filter((w) => DEFAULT_WIDGET_ORDER.includes(w));
        if (!Array.isArray(merged.hiddenWidgets)) merged.hiddenWidgets = [];
        return merged;
      } catch {
        return { ...DEFAULT_SETTINGS, widgetOrder: DEFAULT_WIDGET_ORDER.slice(), hiddenWidgets: [] };
      }
    },
    get(key) {
      return this.getAll()[key];
    },
    set(partial) {
      const next = { ...this.getAll(), ...partial };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch (err) {
        console.warn('Ayarlar kaydedilemedi:', err);
      }
      return next;
    },
    resetWidgets() {
      return this.set({
        widgetOrder: DEFAULT_WIDGET_ORDER.slice(),
        hiddenWidgets: []
      });
    },
    getWeatherCache() {
      try {
        const raw = localStorage.getItem(WEATHER_CACHE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    },
    setWeatherCache(data) {
      try {
        localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({ ...data, fetchedAt: Date.now() }));
      } catch {}
    },
    DEFAULT_WIDGET_ORDER: DEFAULT_WIDGET_ORDER.slice(),
    DEFAULT_SETTINGS: { ...DEFAULT_SETTINGS }
  };

  /* ---------------- Adaptör 1: IndexedDB ---------------- */
  class IndexedDBAdapter {
    constructor(dbName = DB_NAME, version = DB_VERSION, stores = STORES) {
      this.name = 'IndexedDB';
      this.dbName = dbName;
      this.version = version;
      this.stores = stores;
      this.db = null;
    }

    init() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((resolve, reject) => {
        if (!global.indexedDB) {
          reject(new Error('Bu tarayıcı IndexedDB desteklemiyor.'));
          return;
        }
        const request = global.indexedDB.open(this.dbName, this.version);

        request.onupgradeneeded = (event) => {
          const db = event.target.result;
          this.stores.forEach((storeName) => {
            if (!db.objectStoreNames.contains(storeName)) {
              const store = db.createObjectStore(storeName, { keyPath: 'id' });
              if (storeName === 'transactions') store.createIndex('date', 'date', { unique: false });
              if (storeName === 'tasks') store.createIndex('dueDate', 'dueDate', { unique: false });
              if (storeName === 'events') store.createIndex('date', 'date', { unique: false });
              if (storeName === 'vehicleLogs') store.createIndex('vehicleId', 'vehicleId', { unique: false });
              if (storeName === 'notes') store.createIndex('updatedAt', 'updatedAt', { unique: false });
            }
          });
        };

        request.onsuccess = (event) => {
          this.db = event.target.result;
          this.db.onversionchange = () => {
            this.db.close();
            this.db = null;
          };
          resolve(this.db);
        };

        request.onerror = () => reject(request.error || new Error('IndexedDB açılamadı.'));
      });
    }

    _tx(storeName, mode = 'readonly') {
      const tx = this.db.transaction(storeName, mode);
      return { tx, store: tx.objectStore(storeName) };
    }

    async list(storeName) {
      await this.init();
      return new Promise((resolve, reject) => {
        const { store } = this._tx(storeName, 'readonly');
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    }

    async get(storeName, id) {
      await this.init();
      return new Promise((resolve, reject) => {
        const { store } = this._tx(storeName, 'readonly');
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    }

    async put(storeName, item) {
      await this.init();
      return new Promise((resolve, reject) => {
        const { tx, store } = this._tx(storeName, 'readwrite');
        store.put(item);
        tx.oncomplete = () => resolve(item);
        tx.onerror = () => reject(tx.error);
      });
    }

    async bulkPut(storeName, items) {
      await this.init();
      return new Promise((resolve, reject) => {
        const { tx, store } = this._tx(storeName, 'readwrite');
        items.forEach((item) => store.put(item));
        tx.oncomplete = () => resolve(items.length);
        tx.onerror = () => reject(tx.error);
      });
    }

    async remove(storeName, id) {
      await this.init();
      return new Promise((resolve, reject) => {
        const { tx, store } = this._tx(storeName, 'readwrite');
        store.delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    }

    async clear(storeName) {
      await this.init();
      return new Promise((resolve, reject) => {
        const { tx, store } = this._tx(storeName, 'readwrite');
        store.clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    }
  }

  /* ---------------- Adaptör 2: Gelecek Backend (ASP.NET Core / Supabase) ---------------- */
  class RemoteApiAdapter {
    /**
     * Örnek kullanım (gelecekte C# ASP.NET Core API eklendiğinde):
     *   const api = new RemoteApiAdapter('https://api.example.com/api/v1', () => token);
     *   await NexusDB.setAdapter(api);
     *
     * Beklenen REST uç noktaları:
     *   GET    /{store}
     *   GET    /{store}/{id}
     *   POST   /{store}
     *   PUT    /{store}/{id}
     *   DELETE /{store}/{id}
     */
    constructor(baseUrl, getToken = null) {
      this.name = 'RemoteAPI';
      this.baseUrl = String(baseUrl || '').replace(/\/+$/, '');
      this.getToken = getToken;
    }

    async init() {
      if (!this.baseUrl) throw new Error('API baseUrl tanımlı değil.');
      return true;
    }

    _headers() {
      const headers = { 'Content-Type': 'application/json' };
      const token = typeof this.getToken === 'function' ? this.getToken() : null;
      if (token) headers.Authorization = `Bearer ${token}`;
      return headers;
    }

    async _request(path, options = {}) {
      const res = await fetch(`${this.baseUrl}${path}`, {
        ...options,
        headers: { ...this._headers(), ...(options.headers || {}) }
      });
      if (!res.ok) throw new Error(`API Hatası (${res.status}): ${res.statusText}`);
      return res.status === 204 ? null : res.json();
    }

    list(storeName) { return this._request(`/${storeName}`); }
    get(storeName, id) { return this._request(`/${storeName}/${encodeURIComponent(id)}`); }
    put(storeName, item) {
      return this._request(`/${storeName}/${encodeURIComponent(item.id)}`, {
        method: 'PUT',
        body: JSON.stringify(item)
      });
    }
    async bulkPut(storeName, items) {
      for (const item of items) await this.put(storeName, item);
      return items.length;
    }
    remove(storeName, id) {
      return this._request(`/${storeName}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
    clear(storeName) {
      return this._request(`/${storeName}`, { method: 'DELETE' });
    }
  }

  /* ---------------- Demo Veri Üreticisi ---------------- */
  function buildDemoData() {
    const nowIso = new Date().toISOString();
    const today = isoDateOffset(0);
    const vehicleId = 'veh_demo_1';

    return {
      categories: [
        { id: 'cat_salary', name: 'Maaş', type: 'income', color: '#10b981', icon: 'wallet' },
        { id: 'cat_freelance', name: 'Freelance', type: 'income', color: '#06b6d4', icon: 'laptop' },
        { id: 'cat_invest', name: 'Yatırım Getirisi', type: 'income', color: '#8b5cf6', icon: 'trending-up' },
        { id: 'cat_rent', name: 'Kira & Aidat', type: 'expense', color: '#f43f5e', icon: 'home' },
        { id: 'cat_market', name: 'Market & Gıda', type: 'expense', color: '#f59e0b', icon: 'shopping-cart' },
        { id: 'cat_bills', name: 'Faturalar', type: 'expense', color: '#3b82f6', icon: 'zap' },
        { id: 'cat_transport', name: 'Ulaşım & Yakıt', type: 'expense', color: '#06b6d4', icon: 'car' },
        { id: 'cat_tech', name: 'Teknoloji & Abonelik', type: 'expense', color: '#8b5cf6', icon: 'cpu' },
        { id: 'cat_dining', name: 'Kafe & Dışarıda Yemek', type: 'expense', color: '#ec4899', icon: 'utensils' },
        { id: 'cat_health', name: 'Sağlık & Spor', type: 'expense', color: '#14b8a6', icon: 'heart-pulse' }
      ],
      transactions: [
        // Bu ay
        { id: 'tx_d1', type: 'income', title: 'Aylık Maaş', amount: 68500, category: 'Maaş', paymentMethod: 'Banka Transferi', date: isoMonthOffset(0, 1), note: 'Demo veri: Ana gelir', createdAt: nowIso },
        { id: 'tx_d2', type: 'income', title: 'Web Arayüz Danışmanlığı', amount: 14500, category: 'Freelance', paymentMethod: 'Banka Transferi', date: isoMonthOffset(0, 11), note: 'Demo proje teslimi', createdAt: nowIso },
        { id: 'tx_d3', type: 'expense', title: 'Ev Kirası & Aidat', amount: 21500, category: 'Kira & Aidat', paymentMethod: 'Banka Transferi', date: isoMonthOffset(0, 2), note: 'Otomatik havale', createdAt: nowIso },
        { id: 'tx_d4', type: 'expense', title: 'Haftalık Market Alışverişi', amount: 3450, category: 'Market & Gıda', paymentMethod: 'Kredi Kartı', date: isoDateOffset(-2), note: 'Migros', createdAt: nowIso },
        { id: 'tx_d5', type: 'expense', title: 'Elektrik + İnternet + Su', amount: 1920, category: 'Faturalar', paymentMethod: 'Otomatik Ödeme', date: isoMonthOffset(0, 9), note: 'Aylık faturalar', createdAt: nowIso },
        { id: 'tx_d6', type: 'expense', title: 'Akaryakıt (Full Depo)', amount: 2380, category: 'Ulaşım & Yakıt', paymentMethod: 'Kredi Kartı', date: isoDateOffset(-4), note: 'Shell', createdAt: nowIso },
        { id: 'tx_d7', type: 'expense', title: 'Bulut & Dijital Abonelikler', amount: 740, category: 'Teknoloji & Abonelik', paymentMethod: 'Sanal Kart', date: isoMonthOffset(0, 6), note: 'Streaming & Cloud', createdAt: nowIso },
        { id: 'tx_d8', type: 'expense', title: 'Akşam Yemeği & Kahve', amount: 1480, category: 'Kafe & Dışarıda Yemek', paymentMethod: 'Kredi Kartı', date: isoDateOffset(-1), note: 'Arkadaş buluşması', createdAt: nowIso },
        { id: 'tx_d9', type: 'expense', title: 'Spor Salonu Üyeliği', amount: 1600, category: 'Sağlık & Spor', paymentMethod: 'Kredi Kartı', date: isoMonthOffset(0, 5), note: 'Aylık yenileme', createdAt: nowIso },
        { id: 'tx_d10', type: 'expense', title: 'Taze Meyve & Kahvaltılık', amount: 1120, category: 'Market & Gıda', paymentMethod: 'Banka Kartı', date: today, note: 'Semt pazarı', createdAt: nowIso },
        // Geçmiş 5 ay
        { id: 'tx_m1_i', type: 'income', title: 'Aylık Maaş', amount: 68500, category: 'Maaş', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-1, 1), note: '', createdAt: nowIso },
        { id: 'tx_m1_i2', type: 'income', title: 'Temettü Getirisi', amount: 4200, category: 'Yatırım Getirisi', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-1, 18), note: '', createdAt: nowIso },
        { id: 'tx_m1_e1', type: 'expense', title: 'Kira & Aidat', amount: 21500, category: 'Kira & Aidat', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-1, 2), note: '', createdAt: nowIso },
        { id: 'tx_m1_e2', type: 'expense', title: 'Market & Ev İhtiyaçları', amount: 9800, category: 'Market & Gıda', paymentMethod: 'Kredi Kartı', date: isoMonthOffset(-1, 14), note: '', createdAt: nowIso },
        { id: 'tx_m1_e3', type: 'expense', title: 'Faturalar & Ulaşım', amount: 6450, category: 'Faturalar', paymentMethod: 'Kredi Kartı', date: isoMonthOffset(-1, 20), note: '', createdAt: nowIso },
        { id: 'tx_m1_e4', type: 'expense', title: 'Teknoloji Ekipman', amount: 4800, category: 'Teknoloji & Abonelik', paymentMethod: 'Kredi Kartı', date: isoMonthOffset(-1, 22), note: '', createdAt: nowIso },

        { id: 'tx_m2_i', type: 'income', title: 'Aylık Maaş', amount: 64000, category: 'Maaş', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-2, 1), note: '', createdAt: nowIso },
        { id: 'tx_m2_e1', type: 'expense', title: 'Kira & Aidat', amount: 21500, category: 'Kira & Aidat', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-2, 2), note: '', createdAt: nowIso },
        { id: 'tx_m2_e2', type: 'expense', title: 'Market & Sosyal', amount: 13200, category: 'Market & Gıda', paymentMethod: 'Kredi Kartı', date: isoMonthOffset(-2, 16), note: '', createdAt: nowIso },
        { id: 'tx_m2_e3', type: 'expense', title: 'Araç Bakım & Yakıt', amount: 5200, category: 'Ulaşım & Yakıt', paymentMethod: 'Kredi Kartı', date: isoMonthOffset(-2, 21), note: '', createdAt: nowIso },

        { id: 'tx_m3_i', type: 'income', title: 'Aylık Maaş + Prim', amount: 74000, category: 'Maaş', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-3, 1), note: '', createdAt: nowIso },
        { id: 'tx_m3_e1', type: 'expense', title: 'Kira & Aidat', amount: 21500, category: 'Kira & Aidat', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-3, 2), note: '', createdAt: nowIso },
        { id: 'tx_m3_e2', type: 'expense', title: 'Market & Faturalar', amount: 11800, category: 'Market & Gıda', paymentMethod: 'Kredi Kartı', date: isoMonthOffset(-3, 12), note: '', createdAt: nowIso },
        { id: 'tx_m3_e3', type: 'expense', title: 'Sağlık & Diş Kontrolü', amount: 6100, category: 'Sağlık & Spor', paymentMethod: 'Kredi Kartı', date: isoMonthOffset(-3, 19), note: '', createdAt: nowIso },

        { id: 'tx_m4_i', type: 'income', title: 'Aylık Maaş', amount: 64000, category: 'Maaş', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-4, 1), note: '', createdAt: nowIso },
        { id: 'tx_m4_e1', type: 'expense', title: 'Kira & Aidat', amount: 21500, category: 'Kira & Aidat', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-4, 2), note: '', createdAt: nowIso },
        { id: 'tx_m4_e2', type: 'expense', title: 'Genel Harcamalar', amount: 16900, category: 'Kafe & Dışarıda Yemek', paymentMethod: 'Kredi Kartı', date: isoMonthOffset(-4, 15), note: '', createdAt: nowIso },

        { id: 'tx_m5_i', type: 'income', title: 'Aylık Maaş + Freelance', amount: 71500, category: 'Maaş', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-5, 1), note: '', createdAt: nowIso },
        { id: 'tx_m5_e1', type: 'expense', title: 'Kira & Aidat', amount: 20000, category: 'Kira & Aidat', paymentMethod: 'Banka Transferi', date: isoMonthOffset(-5, 2), note: '', createdAt: nowIso },
        { id: 'tx_m5_e2', type: 'expense', title: 'Market & Faturalar', amount: 14700, category: 'Market & Gıda', paymentMethod: 'Kredi Kartı', date: isoMonthOffset(-5, 18), note: '', createdAt: nowIso }
      ],
      budgets: [
        { id: 'bud_1', category: 'Market & Gıda', limit: 10000 },
        { id: 'bud_2', category: 'Ulaşım & Yakıt', limit: 4500 },
        { id: 'bud_3', category: 'Faturalar', limit: 3500 },
        { id: 'bud_4', category: 'Kafe & Dışarıda Yemek', limit: 4000 },
        { id: 'bud_5', category: 'Teknoloji & Abonelik', limit: 2000 },
        { id: 'bud_6', category: 'Sağlık & Spor', limit: 2500 }
      ],
      debts: [
        { id: 'debt_1', type: 'receivable', person: 'Mert Yılmaz', title: 'Ortak tatil kaparo ödemesi', amount: 6500, paidAmount: 2500, dueDate: isoDateOffset(12), status: 'open', note: 'Kalan tutar maaş sonrası' },
        { id: 'debt_2', type: 'payable', person: 'Akbank Ek Hesap', title: 'Kışlık lastik taksiti', amount: 12000, paidAmount: 4000, dueDate: isoDateOffset(18), status: 'open', note: '3 taksit kaldı' },
        { id: 'debt_3', type: 'receivable', person: 'Selin Kaya', title: 'Kamera lens kiralama payı', amount: 1850, paidAmount: 1850, dueDate: isoDateOffset(-5), status: 'settled', note: 'Kapatıldı' }
      ],
      savingsGoals: [
        { id: 'sav_1', name: 'Acil Durum Fonu', targetAmount: 150000, currentAmount: 96500, deadline: isoDateOffset(180), color: '#06b6d4' },
        { id: 'sav_2', name: 'Yaz Tatili & Avrupa Gezisi', targetAmount: 75000, currentAmount: 42000, deadline: isoDateOffset(150), color: '#3b82f6' },
        { id: 'sav_3', name: 'Yeni Dizüstü Bilgisayar', targetAmount: 65000, currentAmount: 28500, deadline: isoDateOffset(110), color: '#8b5cf6' }
      ],
      tasks: [
        { id: 'tsk_1', title: 'Aylık bütçe planını gözden geçir', description: 'Market ve fatura hedeflerini güncelle.', dueDate: today, dueTime: '10:30', priority: 'high', category: 'Finans', recurrence: 'monthly', completed: false, createdAt: nowIso },
        { id: 'tsk_2', title: 'Araç lastik basıncını kontrol et', description: 'Kış lastikleri soğuk havada 32-34 PSI olmalı.', dueDate: today, dueTime: '18:00', priority: 'medium', category: 'Araç', recurrence: 'none', completed: false, createdAt: nowIso },
        { id: 'tsk_3', title: 'Proje sunum slaytlarını tamamla', description: 'Q1 hedefleri ve metrik grafikleri eklenecek.', dueDate: today, dueTime: '15:00', priority: 'high', category: 'İş', recurrence: 'none', completed: true, completedAt: nowIso, createdAt: nowIso },
        { id: 'tsk_4', title: 'Akşam 40 dakika yürüyüş / koşu', description: 'Haftalık spor hedefi', dueDate: today, dueTime: '20:00', priority: 'low', category: 'Sağlık', recurrence: 'daily', completed: false, createdAt: nowIso },
        { id: 'tsk_5', title: 'Kombi yıllık bakım randevusu al', description: 'Servis numarası ev kayıtlarında mevcut.', dueDate: isoDateOffset(2), dueTime: '11:00', priority: 'medium', category: 'Ev', recurrence: 'none', completed: false, createdAt: nowIso },
        { id: 'tsk_6', title: 'Haftalık kod & dosya yedeklemesi', description: 'NEXUS JSON yedeğini indir.', dueDate: isoDateOffset(4), dueTime: '21:00', priority: 'medium', category: 'Kişisel', recurrence: 'weekly', completed: false, createdAt: nowIso },
        { id: 'tsk_7', title: 'Diş hekimi kontrol randevusu', description: '6 aylık rutin kontrol', dueDate: isoDateOffset(6), dueTime: '14:30', priority: 'low', category: 'Sağlık', recurrence: 'none', completed: false, createdAt: nowIso }
      ],
      events: [
        { id: 'ev_1', title: 'Ürün Tasarım Toplantısı', date: today, startTime: '11:00', endTime: '12:00', category: 'İş', color: '#06b6d4', location: 'Google Meet', description: 'Yeni dashboard ekranları incelemesi' },
        { id: 'ev_2', title: 'Mert ile Kahve & Sohbet', date: today, startTime: '19:00', endTime: '20:30', category: 'Sosyal', color: '#8b5cf6', location: 'Moda Sahil', description: 'Hafta sonu planı' },
        { id: 'ev_3', title: 'Aile Yemeği', date: isoDateOffset(1), startTime: '19:30', endTime: '22:00', category: 'Aile', color: '#10b981', location: 'Ev', description: 'Akşam yemeği buluşması' },
        { id: 'ev_4', title: 'Araç Periyodik Bakım Randevusu', date: isoDateOffset(5), startTime: '09:30', endTime: '12:30', category: 'Araç', color: '#f59e0b', location: 'Yetkili Servis', description: '60.000 km bakım ve filtre değişimi' },
        { id: 'ev_5', title: 'Online Finans Webinarı', date: isoDateOffset(9), startTime: '20:00', endTime: '21:30', category: 'Eğitim', color: '#3b82f6', location: 'Zoom', description: 'Kişisel portföy çeşitlendirme' },
        { id: 'ev_6', title: 'Yıl Sonu Değerlendirme', date: isoDateOffset(14), startTime: '16:00', endTime: '17:00', category: 'Kişisel', color: '#ec4899', location: 'Çalışma Odası', description: 'Yeni yıl hedeflerini yaz' }
      ],
      shopping: [
        { id: 'shp_1', name: 'Süt (Laktozsuz)', quantity: 2, unit: 'Litre', category: 'Süt & Kahvaltılık', checked: false, urgent: true, price: 96 },
        { id: 'shp_2', name: 'Filtre Kahve Çekirdeği', quantity: 1, unit: 'Paket', category: 'İçecek', checked: false, urgent: false, price: 320 },
        { id: 'shp_3', name: 'Bulaşık Makinesi Tableti', quantity: 1, unit: 'Kutu', category: 'Temizlik', checked: false, urgent: true, price: 245 },
        { id: 'shp_4', name: 'Zeytinyağı (Soğuk Sıkım)', quantity: 1, unit: 'Litre', category: 'Gıda', checked: false, urgent: false, price: 420 },
        { id: 'shp_5', name: 'Yumurta (15\'li Gezen Tavuk)', quantity: 1, unit: 'Paket', category: 'Süt & Kahvaltılık', checked: true, urgent: false, price: 110 },
        { id: 'shp_6', name: 'AA Şarjlı Pil', quantity: 4, unit: 'Adet', category: 'Ev & Hırdavat', checked: false, urgent: false, price: 180 }
      ],
      inventory: [
        { id: 'inv_1', name: 'OLED Televizyon 55"', category: 'Elektronik', location: 'Salon', quantity: 1, minQuantity: 1, unit: 'Adet', serialNumber: 'OLED55-99421', purchaseDate: isoDateOffset(-390), purchasePrice: 42500, warrantyEnd: isoDateOffset(340), notes: 'Fatura dijital klasörde' },
        { id: 'inv_2', name: 'Robot Süpürge', category: 'Beyaz Eşya', location: 'Salon', quantity: 1, minQuantity: 1, unit: 'Adet', serialNumber: 'ROB-S8-1120', purchaseDate: isoDateOffset(-580), purchasePrice: 18900, warrantyEnd: isoDateOffset(45), notes: 'Garanti bitimine az kaldı' },
        { id: 'inv_3', name: 'Espresso Kahve Makinesi', category: 'Mutfak', location: 'Mutfak', quantity: 1, minQuantity: 1, unit: 'Adet', serialNumber: 'ESP-302-TR', purchaseDate: isoDateOffset(-140), purchasePrice: 14200, warrantyEnd: isoDateOffset(590), notes: 'Kireç çözücü tablet stoku kontrol et' },
        { id: 'inv_4', name: 'Bulaşık Deterjanı Tablet', category: 'Temizlik Stoku', location: 'Mutfak Alt Dolap', quantity: 6, minQuantity: 12, unit: 'Adet', serialNumber: '', purchaseDate: isoDateOffset(-25), purchasePrice: 245, warrantyEnd: '', notes: 'Düşük stok uyarısı' },
        { id: 'inv_5', name: 'Çamaşır Yumuşatıcı', category: 'Temizlik Stoku', location: 'Banyo', quantity: 1, minQuantity: 2, unit: 'Şişe', serialNumber: '', purchaseDate: isoDateOffset(-30), purchasePrice: 115, warrantyEnd: '', notes: 'Yedek alınacak' },
        { id: 'inv_6', name: 'Yedek LED Ampul (E27)', category: 'Aydınlatma', location: 'Depo Dolabı', quantity: 4, minQuantity: 2, unit: 'Adet', serialNumber: '', purchaseDate: isoDateOffset(-90), purchasePrice: 220, warrantyEnd: '', notes: 'Gün ışığı 4000K' }
      ],
      serviceRecords: [
        { id: 'srv_1', itemName: 'Yoğuşmalı Kombi', category: 'Isıtma & Soğutma', type: 'reminder', date: isoDateOffset(-350), nextDueDate: isoDateOffset(15), provider: 'Yetkili Teknik Servis', cost: 1450, status: 'pending', notes: 'Yıllık petek ve baca kontrolü' },
        { id: 'srv_2', itemName: 'Salon Klima (İnverter)', category: 'Isıtma & Soğutma', type: 'service', date: isoDateOffset(-180), nextDueDate: isoDateOffset(185), provider: 'İklimlendirme A.Ş.', cost: 1200, status: 'done', notes: 'Gaz basıncı ölçüldü, filtreler temizlendi' },
        { id: 'srv_3', itemName: 'Su Arıtma Cihazı', category: 'Mutfak', type: 'reminder', date: isoDateOffset(-160), nextDueDate: isoDateOffset(24), provider: 'AquaTech Servis', cost: 980, status: 'pending', notes: '3\'lü ön filtre değişim zamanı' }
      ],
      vehicles: [
        {
          id: vehicleId,
          make: 'Volkswagen',
          model: 'Golf 1.5 eTSI Style',
          year: 2023,
          plate: '34 NXS 2026',
          fuelType: 'Hibrit / Benzin',
          color: 'Aytaşı Grisi',
          currentKm: 58420,
          nextServiceKm: 60000,
          nextServiceDate: isoDateOffset(38),
          inspectionEnd: isoDateOffset(128),
          insuranceEnd: isoDateOffset(22),
          kaskoEnd: isoDateOffset(64),
          tireSummerInfo: 'Michelin Primacy 4 • 225/45 R17 (Diş: 6.2mm)',
          tireWinterInfo: 'Continental WinterContact • 205/55 R16 (Diş: 7.4mm)',
          currentTire: 'winter',
          notes: 'Demo araç kaydı. Tüm bakım ve poliçe tarihlerini güncel tutabilirsiniz.'
        }
      ],
      vehicleLogs: [
        { id: 'vlog_1', vehicleId, date: isoDateOffset(-4), km: 58420, type: 'fuel', title: 'Full Depo Benzin', cost: 2380, provider: 'Shell', nextKm: '', nextDate: '', notes: '41.2 L' },
        { id: 'vlog_2', vehicleId, date: isoDateOffset(-42), km: 56200, type: 'tire', title: 'Kış Lastiği Değişimi & Balans', cost: 1100, provider: 'Lastik Merkezi', nextKm: '', nextDate: isoDateOffset(120), notes: 'Yazlık lastikler otele teslim edildi' },
        { id: 'vlog_3', vehicleId, date: isoDateOffset(-155), km: 45100, type: 'maintenance', title: '45.000 km Periyodik Bakım', cost: 8750, provider: 'Yetkili Servis', nextKm: 60000, nextDate: isoDateOffset(38), notes: 'Motor yağı, yağ/hava/polen filtreleri değişti' },
        { id: 'vlog_4', vehicleId, date: isoDateOffset(-290), km: 38900, type: 'insurance', title: 'Kasko Yenileme', cost: 16400, provider: 'Anadolu Sigorta', nextKm: '', nextDate: isoDateOffset(64), notes: 'Genişletilmiş paket' }
      ],
      notes: [
        {
          id: 'note_1',
          title: '2027 Hedefleri & Öncelikler',
          content: '1. Acil durum fonunu %100 seviyesine ulaştır.\n2. Haftada en az 3 gün düzenli yürüyüş yap.\n3. Kişisel projeler için her akşam 45 dakika ayır.\n4. Araç bakım ve ev garanti belgelerini dijitalleştir.',
          category: 'Kişisel',
          tags: ['hedefler', 'plan', 'yılsonu'],
          pinned: true,
          color: '#06b6d4',
          createdAt: nowIso,
          updatedAt: nowIso
        },
        {
          id: 'note_2',
          title: 'Ev Wi-Fi & Cihaz Bilgileri',
          content: 'Salon Modem DNS: Cloudflare (1.1.1.1)\nTV IP: DHCP sabitlendi\nKombi servis tel: 444 0 000 (Demo)',
          category: 'Ev',
          tags: ['teknik', 'modem'],
          pinned: true,
          color: '#3b82f6',
          createdAt: nowIso,
          updatedAt: nowIso
        },
        {
          id: 'note_3',
          title: 'Okunacak Kitap Listesi',
          content: '- Atomic Habits (James Clear)\n- Deep Work (Cal Newport)\n- Designing Data-Intensive Applications',
          category: 'Gelişim',
          tags: ['kitap', 'okuma'],
          pinned: false,
          color: '#8b5cf6',
          createdAt: nowIso,
          updatedAt: nowIso
        },
        {
          id: 'note_4',
          title: 'Hafta Sonu Alışveriş & Hazırlık',
          content: 'Misafir gelmeden önce salon düzeni, kahve çekirdeği ve tatlı siparişini kontrol et.',
          category: 'Pratik',
          tags: ['haftasonu', 'misafir'],
          pinned: false,
          color: '#10b981',
          createdAt: nowIso,
          updatedAt: nowIso
        }
      ],
      reminders: [
        { id: 'rem_1', title: 'Trafik sigortası yenileme teklifi al', date: isoDateOffset(2), time: '10:00', category: 'Araç', priority: 'high', done: false },
        { id: 'rem_2', title: 'Robot süpürge garanti bitiş kontrolü', date: isoDateOffset(5), time: '18:00', category: 'Ev', priority: 'medium', done: false },
        { id: 'rem_3', title: 'Elektrik ve internet faturalarını kontrol et', date: isoDateOffset(0), time: '21:00', category: 'Finans', priority: 'high', done: false },
        { id: 'rem_4', title: 'Su içme & kısa mola hatırlatması', date: isoDateOffset(0), time: '16:30', category: 'Sağlık', priority: 'low', done: false }
      ],
      customWidgets: [
        {
          id: 'cw_1',
          title: 'Yaz Tatili Geri Sayım',
          type: 'countdown',
          targetDate: isoDateOffset(120),
          value: 'Hedef: Antalya & Kaş',
          color: '#06b6d4',
          icon: 'plane'
        },
        {
          id: 'cw_2',
          title: 'Günlük Su Hedefi',
          type: 'counter',
          current: 5,
          target: 8,
          unit: 'Bardak',
          color: '#3b82f6',
          icon: 'droplets'
        }
      ],
      devices: [
        {
          id: 'dev_1',
          name: 'Çalışma PC (Windows 11)',
          type: 'pc',
          ip: '192.168.1.42',
          mac: 'A4:BB:6D:12:9F:01',
          os: 'Windows 11 Pro',
          online: true,
          supportsPowerOff: true,
          supportsScreen: true,
          cpu: 24,
          ram: 58,
          notes: 'Ana geliştirme bilgisayarı (Demo)'
        },
        {
          id: 'dev_2',
          name: 'Salon Smart TV (OLED 55")',
          type: 'tv',
          ip: '192.168.1.68',
          mac: '00:E0:4C:36:11:4A',
          os: 'webOS / Android TV',
          online: true,
          supportsPowerOff: true,
          supportsScreen: false,
          notes: 'Wi-Fi 5GHz bağlı (Demo)'
        },
        {
          id: 'dev_3',
          name: 'Ev Sunucusu / Raspberry Pi',
          type: 'server',
          ip: '192.168.1.10',
          mac: 'DC:A6:32:7E:21:99',
          os: 'Debian Linux',
          online: true,
          supportsPowerOff: true,
          supportsScreen: true,
          cpu: 12,
          ram: 41,
          notes: 'NEXUS Bridge & Pi-hole (Demo)'
        },
        {
          id: 'dev_4',
          name: 'Kaan Telefon',
          type: 'phone',
          ip: '192.168.1.105',
          mac: 'F8:FF:C2:08:77:B2',
          os: 'Android / iOS',
          online: true,
          supportsPowerOff: false,
          supportsScreen: false,
          notes: 'Mobil istemci (Demo)'
        }
      ],
      documents: [
        {
          id: 'doc_1',
          title: 'Pasaport (Bordo)',
          category: 'Kimlik & Resmi',
          docNumber: 'U12345678',
          issueDate: isoDateOffset(-900),
          expiryDate: isoDateOffset(920),
          tags: ['seyahat', 'resmi'],
          notes: 'Demo belge kaydı. Geçerlilik bitiş tarihini takip eder.'
        },
        {
          id: 'doc_2',
          title: 'Ev Kira Sözleşmesi',
          category: 'Sözleşme',
          docNumber: 'KIRA-2026',
          issueDate: isoDateOffset(-210),
          expiryDate: isoDateOffset(155),
          tags: ['ev', 'kira'],
          notes: 'Yıllık yenileme ve TÜFE oranı notları'
        },
        {
          id: 'doc_3',
          title: 'Araç Kasko Poliçesi',
          category: 'Sigorta',
          docNumber: 'POL-889412',
          issueDate: isoDateOffset(-300),
          expiryDate: isoDateOffset(64),
          tags: ['araç', 'sigorta'],
          notes: 'Anadolu Sigorta genişletilmiş kasko'
        }
      ]
    };
  }

  /* ---------------- Birleşik Repository: NexusDB ---------------- */
  class NexusRepository {
    constructor() {
      this.adapter = new IndexedDBAdapter();
      this.ready = false;
      this.STORES = STORES.slice();
    }

    async setAdapter(adapter) {
      await adapter.init();
      this.adapter = adapter;
      this.ready = true;
    }

    getAdapterName() {
      return this.adapter.name;
    }

    async init({ autoSeed = true } = {}) {
      if (this.ready) return;
      await this.adapter.init();
      this.ready = true;

      if (autoSeed && !SettingsStore.get('seeded')) {
        const existingTx = await this.adapter.list('transactions');
        const existingTasks = await this.adapter.list('tasks');
        if (existingTx.length === 0 && existingTasks.length === 0) {
          await this.loadDemoData();
        } else {
          SettingsStore.set({ seeded: true });
        }
      }
    }

    async list(storeName) {
      await this.init({ autoSeed: false });
      return this.adapter.list(storeName);
    }

    async get(storeName, id) {
      await this.init({ autoSeed: false });
      return this.adapter.get(storeName, id);
    }

    async add(storeName, item) {
      await this.init({ autoSeed: false });
      const record = {
        ...item,
        id: item.id || uid(storeName.slice(0, 3)),
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      return this.adapter.put(storeName, record);
    }

    async update(storeName, item) {
      await this.init({ autoSeed: false });
      if (!item.id) throw new Error('Güncellenecek kaydın id alanı eksik.');
      const record = { ...item, updatedAt: new Date().toISOString() };
      return this.adapter.put(storeName, record);
    }

    async remove(storeName, id) {
      await this.init({ autoSeed: false });
      return this.adapter.remove(storeName, id);
    }

    async clearStore(storeName) {
      await this.init({ autoSeed: false });
      return this.adapter.clear(storeName);
    }

    async loadDemoData() {
      await this.init({ autoSeed: false });
      const demo = buildDemoData();
      for (const storeName of STORES) {
        await this.adapter.clear(storeName);
        const rows = demo[storeName] || [];
        if (rows.length) await this.adapter.bulkPut(storeName, rows);
      }
      SettingsStore.set({ seeded: true, demoActive: true });
      return true;
    }

    async wipeAllData() {
      await this.init({ autoSeed: false });
      for (const storeName of STORES) {
        await this.adapter.clear(storeName);
      }
      SettingsStore.set({ seeded: true, demoActive: false });
      return true;
    }

    async exportAll() {
      await this.init({ autoSeed: false });
      const data = {};
      for (const storeName of STORES) {
        data[storeName] = await this.adapter.list(storeName);
      }
      return {
        app: 'NEXUS – Personal Life Dashboard',
        schemaVersion: DB_VERSION,
        exportedAt: new Date().toISOString(),
        settings: SettingsStore.getAll(),
        data
      };
    }

    async importAll(payload, { mode = 'replace' } = {}) {
      await this.init({ autoSeed: false });
      if (!payload || typeof payload !== 'object' || !payload.data) {
        throw new Error('Geçersiz yedek dosyası formatı.');
      }
      for (const storeName of STORES) {
        const rows = payload.data[storeName];
        if (!Array.isArray(rows)) continue;
        if (mode === 'replace') await this.adapter.clear(storeName);
        const validRows = rows.filter((r) => r && typeof r === 'object').map((r) => ({
          ...r,
          id: r.id || uid(storeName.slice(0, 3))
        }));
        if (validRows.length) await this.adapter.bulkPut(storeName, validRows);
      }
      if (payload.settings && typeof payload.settings === 'object') {
        SettingsStore.set({
          ...payload.settings,
          seeded: true,
          demoActive: Boolean(payload.settings.demoActive)
        });
      } else {
        SettingsStore.set({ seeded: true, demoActive: false });
      }
      return true;
    }

    toCSV(rows) {
      if (!Array.isArray(rows) || rows.length === 0) return '';
      const keys = Array.from(rows.reduce((set, row) => {
        Object.keys(row).forEach((k) => set.add(k));
        return set;
      }, new Set()));

      const escapeCell = (val) => {
        if (val === null || val === undefined) return '';
        const str = Array.isArray(val) ? val.join('; ') : typeof val === 'object' ? JSON.stringify(val) : String(val);
        if (/[",\n\r;]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
        return str;
      };

      const lines = [keys.join(',')];
      rows.forEach((row) => {
        lines.push(keys.map((k) => escapeCell(row[k])).join(','));
      });
      return '\uFEFF' + lines.join('\r\n');
    }

    async downloadCSV(storeName, filename) {
      const rows = await this.list(storeName);
      const csv = this.toCSV(rows);
      const blob = new Blob([csv || '\uFEFF'], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || `nexus-${storeName}-${isoDateOffset(0)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return rows.length;
    }

    async getStorageStats() {
      await this.init({ autoSeed: false });
      const counts = {};
      let total = 0;
      for (const storeName of STORES) {
        const list = await this.adapter.list(storeName);
        counts[storeName] = list.length;
        total += list.length;
      }
      let estimate = null;
      if (navigator.storage && typeof navigator.storage.estimate === 'function') {
        try {
          estimate = await navigator.storage.estimate();
        } catch {}
      }
      return { counts, total, estimate, adapter: this.getAdapterName() };
    }
  }

  global.NexusDB = new NexusRepository();
  global.NexusAdapters = { IndexedDBAdapter, RemoteApiAdapter };
  global.SettingsStore = SettingsStore;
  global.NexusDateUtil = { isoDateOffset, isoMonthOffset, uid };
})(window);
