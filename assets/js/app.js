/**
 * NEXUS – Application Core, Router, UI Helpers & Weather Service (app.js)
 */
(function (global) {
  'use strict';

  const ROUTES = {
    dashboard: { title: 'Genel Bakış', subtitle: 'Your Life. One Dashboard.', module: 'DashboardModule' },
    finance:   { title: 'Finans', subtitle: 'Gelir, gider, bütçe, borç/alacak ve birikim hedefleri', module: 'FinanceModule' },
    tasks:     { title: 'Görevler & Ajanda', subtitle: 'Öncelikler, tekrarlanan görevler ve günlük takip', module: 'TasksModule' },
    calendar:  { title: 'Takvim', subtitle: 'Günlük, haftalık ve aylık etkinlik planı', module: 'CalendarModule' },
    home:      { title: 'Ev Yönetimi', subtitle: 'Alışveriş, envanter, stok, garanti ve bakım kayıtları', module: 'HomeModule' },
    vehicle:   { title: 'Araç Takibi', subtitle: 'Kilometre, bakım geçmişi, lastik, muayene ve sigorta', module: 'VehicleModule' },
    notes:     { title: 'Notlar', subtitle: 'Hızlı notlar, kategoriler, etiketler ve sabitleme', module: 'NotesModule' },
    documents: { title: 'Belgeler & Kasa', subtitle: 'Kimlik, sözleşme, poliçe ve kişisel belge yönetimi', module: 'DocumentsModule' },
    network:   { title: 'Wi-Fi & Cihazlar', subtitle: 'Ev ağı cihazları, uzaktan kapatma ve ekran izleme', module: 'NetworkModule' },
    settings:  { title: 'Ayarlar & Yedekleme', subtitle: 'Görünüm, Supabase bulut, JSON/CSV yedek ve PWA', module: 'SettingsModule' }
  };

  const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const TR_MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

  const CITY_PRESETS = [
    { name: 'İstanbul', lat: 41.0082, lon: 28.9784 },
    { name: 'Ankara', lat: 39.9334, lon: 32.8597 },
    { name: 'İzmir', lat: 38.4237, lon: 27.1428 },
    { name: 'Bursa', lat: 40.1885, lon: 29.0610 },
    { name: 'Antalya', lat: 36.8969, lon: 30.7133 },
    { name: 'Trabzon', lat: 41.0027, lon: 39.7168 },
    { name: 'Adana', lat: 37.0000, lon: 35.3213 },
    { name: 'Eskişehir', lat: 39.7767, lon: 30.5206 }
  ];

  const activeCharts = new Map();
  let currentRoute = 'dashboard';
  let deferredInstallPrompt = null;

  /* ---------------- Güvenli HTML & Formatlayıcılar ---------------- */
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount, withSign = false) {
    const num = Number(amount) || 0;
    const sym = SettingsStore.get('currencySymbol') || '₺';
    const abs = Math.abs(num).toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    if (withSign) {
      return `${num < 0 ? '-' : '+'}${sym}${abs}`;
    }
    return `${num < 0 ? '-' : ''}${sym}${abs}`;
  }

  function formatDateTR(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr.length === 10 ? `${isoStr}T12:00:00` : isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return `${d.getDate()} ${TR_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }

  function formatShortDateTR(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr.length === 10 ? `${isoStr}T12:00:00` : isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return `${d.getDate()} ${TR_MONTHS_SHORT[d.getMonth()]}`;
  }

  function daysUntil(isoStr) {
    if (!isoStr) return null;
    const target = new Date(isoStr.length === 10 ? `${isoStr}T12:00:00` : isoStr);
    const now = new Date();
    now.setHours(12, 0, 0, 0);
    return Math.round((target - now) / 86400000);
  }

  function getGreeting() {
    const h = new Date().getHours();
    if (h < 6) return 'İyi Geceler';
    if (h < 12) return 'Günaydın';
    if (h < 18) return 'İyi Günler';
    return 'İyi Akşamlar';
  }

  function getMonthKey(isoStr) {
    return (isoStr || '').slice(0, 7);
  }

  function currentMonthKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function monthLabel(ym) {
    const [y, m] = ym.split('-').map(Number);
    return `${TR_MONTHS[(m || 1) - 1]} ${y}`;
  }

  function priorityMeta(p) {
    if (p === 'high') return { label: 'Yüksek', cls: 'rose' };
    if (p === 'medium') return { label: 'Orta', cls: 'amber' };
    return { label: 'Düşük', cls: 'emerald' };
  }

  function recurrenceLabel(r) {
    const map = { none: 'Tek Sefer', daily: 'Günlük', weekly: 'Haftalık', monthly: 'Aylık' };
    return map[r] || 'Tek Sefer';
  }

  function nextRecurringDate(isoStr, recurrence) {
    const base = isoStr ? new Date(`${isoStr}T12:00:00`) : new Date();
    if (recurrence === 'daily') base.setDate(base.getDate() + 1);
    else if (recurrence === 'weekly') base.setDate(base.getDate() + 7);
    else if (recurrence === 'monthly') base.setMonth(base.getMonth() + 1);
    else return isoStr;
    return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
  }

  /* ---------------- İkon & Grafik Yardımcıları ---------------- */
  function refreshIcons(scope) {
    if (global.lucide && typeof global.lucide.createIcons === 'function') {
      try {
        global.lucide.createIcons(scope ? { attrs: {}, nameAttr: 'data-lucide', root: scope } : undefined);
      } catch {
        global.lucide.createIcons();
      }
    }
  }

  function destroyCharts() {
    activeCharts.forEach((chart) => {
      try { chart.destroy(); } catch {}
    });
    activeCharts.clear();
  }

  function createChart(key, canvas, config) {
    if (!global.Chart || !canvas) return null;
    if (activeCharts.has(key)) {
      try { activeCharts.get(key).destroy(); } catch {}
    }
    const chart = new global.Chart(canvas, config);
    activeCharts.set(key, chart);
    return chart;
  }

  /* ---------------- Toast Bildirimleri ---------------- */
  function toast(message, type = 'info', duration = 3000) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const iconName = type === 'success' ? 'check-circle-2' : type === 'error' ? 'alert-circle' : type === 'warning' ? 'alert-triangle' : 'sparkles';
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<i data-lucide="${iconName}" style="width:18px;height:18px;flex-shrink:0;"></i><span>${esc(message)}</span>`;
    container.appendChild(el);
    refreshIcons();
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(20px)';
      el.style.transition = 'all 220ms ease';
      setTimeout(() => el.remove(), 230);
    }, duration);
  }

  /* ---------------- Modern Modal & Onay Sistemi ---------------- */
  function openModal({ title, bodyHtml, footerHtml = '', size = '', onOpen = null }) {
    closeModal();
    const root = document.getElementById('modalRoot');
    if (!root) return null;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-box ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-header">
          <h3>${esc(title)}</h3>
          <button class="icon-btn sm" type="button" data-modal-close aria-label="Kapat">
            <i data-lucide="x"></i>
          </button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
      </div>
    `;
    root.appendChild(backdrop);
    refreshIcons();

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target.closest('[data-modal-close]')) {
        closeModal();
      }
    });

    const escHandler = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        document.removeEventListener('keydown', escHandler);
      }
    };
    document.addEventListener('keydown', escHandler);
    backdrop._escHandler = escHandler;

    if (typeof onOpen === 'function') onOpen(backdrop);
    return backdrop;
  }

  function closeModal() {
    const root = document.getElementById('modalRoot');
    if (!root) return;
    const backdrop = root.querySelector('.modal-backdrop');
    if (backdrop && backdrop._escHandler) {
      document.removeEventListener('keydown', backdrop._escHandler);
    }
    root.innerHTML = '';
  }

  function confirmDialog({ title = 'Onay', message, confirmText = 'Evet, Devam Et', danger = true }) {
    return new Promise((resolve) => {
      let resolved = false;
      const done = (val) => {
        if (resolved) return;
        resolved = true;
        closeModal();
        resolve(val);
      };
      const modal = openModal({
        title,
        bodyHtml: `<p style="margin:0;color:var(--text-secondary);font-size:14px;">${esc(message)}</p>`,
        footerHtml: `
          <button class="btn" type="button" id="cfCancel">Vazgeç</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" id="cfOk">${esc(confirmText)}</button>
        `,
        onOpen: (el) => {
          el.querySelector('#cfCancel').onclick = () => done(false);
          el.querySelector('#cfOk').onclick = () => done(true);
          el.addEventListener('click', (e) => {
            if (e.target === el || e.target.closest('[data-modal-close]')) done(false);
          });
        }
      });
      if (!modal) resolve(false);
    });
  }

  /* ---------------- Hava Durumu Servisi (Open-Meteo + Cache) ---------------- */
  function mapWeatherCode(code) {
    if (code === 0) return { label: 'Açık & Güneşli', icon: 'sun' };
    if ([1, 2].includes(code)) return { label: 'Az Bulutlu', icon: 'cloud-sun' };
    if (code === 3) return { label: 'Çok Bulutlu', icon: 'cloud' };
    if ([45, 48].includes(code)) return { label: 'Sisli', icon: 'cloud-fog' };
    if ([51, 53, 55, 56, 57].includes(code)) return { label: 'Çiseleyen Yağmur', icon: 'cloud-drizzle' };
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: 'Yağmurlu', icon: 'cloud-rain' };
    if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: 'Karlı', icon: 'cloud-snow' };
    if ([95, 96, 99].includes(code)) return { label: 'Fırtınalı', icon: 'cloud-lightning' };
    return { label: 'Parçalı Bulutlu', icon: 'cloud-sun' };
  }

  async function fetchWeather(force = false) {
    const city = SettingsStore.get('city') || 'İstanbul';
    const lat = SettingsStore.get('latitude') ?? 41.0082;
    const lon = SettingsStore.get('longitude') ?? 28.9784;
    const cached = SettingsStore.getWeatherCache();
    const isFresh = cached && cached.city === city && (Date.now() - (cached.fetchedAt || 0) < 25 * 60 * 1000);

    if (!force && isFresh) return cached;

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('Hava durumu alınamadı');
      const json = await res.json();
      const cur = json.current || {};
      const info = mapWeatherCode(cur.weather_code ?? 2);
      const payload = {
        city,
        temp: Math.round(cur.temperature_2m ?? 12),
        feelsLike: Math.round(cur.apparent_temperature ?? cur.temperature_2m ?? 11),
        humidity: Math.round(cur.relative_humidity_2m ?? 60),
        wind: Math.round(cur.wind_speed_10m ?? 14),
        high: Math.round(json.daily?.temperature_2m_max?.[0] ?? 15),
        low: Math.round(json.daily?.temperature_2m_min?.[0] ?? 7),
        label: info.label,
        icon: info.icon,
        source: 'live'
      };
      SettingsStore.setWeatherCache(payload);
      return payload;
    } catch {
      if (cached) return { ...cached, source: 'cache' };
      return {
        city,
        temp: 11,
        feelsLike: 9,
        humidity: 68,
        wind: 16,
        high: 13,
        low: 6,
        label: 'Parçalı Bulutlu (Çevrimdışı)',
        icon: 'cloud-sun',
        source: 'demo'
      };
    }
  }

  /* ---------------- Hızlı Ekle Menüsü ---------------- */
  function openQuickAddMenu() {
    openModal({
      title: 'Hızlı Ekle',
      bodyHtml: `
        <div class="grid-2">
          <button class="btn" type="button" data-qa="task" style="justify-content:flex-start;padding:14px;">
            <i data-lucide="check-square" class="text-cyan"></i> Yeni Görev
          </button>
          <button class="btn" type="button" data-qa="transaction" style="justify-content:flex-start;padding:14px;">
            <i data-lucide="wallet" class="text-emerald"></i> Gelir / Gider
          </button>
          <button class="btn" type="button" data-qa="event" style="justify-content:flex-start;padding:14px;">
            <i data-lucide="calendar-plus" class="text-blue"></i> Takvim Etkinliği
          </button>
          <button class="btn" type="button" data-qa="shopping" style="justify-content:flex-start;padding:14px;">
            <i data-lucide="shopping-cart" class="text-amber"></i> Alışveriş Ürünü
          </button>
          <button class="btn" type="button" data-qa="note" style="justify-content:flex-start;padding:14px;">
            <i data-lucide="sticky-note" class="text-violet"></i> Hızlı Not
          </button>
          <button class="btn" type="button" data-qa="reminder" style="justify-content:flex-start;padding:14px;">
            <i data-lucide="bell-plus" class="text-rose"></i> Hatırlatma
          </button>
        </div>
      `,
      onOpen: (el) => {
        el.querySelectorAll('[data-qa]').forEach((btn) => {
          btn.onclick = () => {
            const action = btn.dataset.qa;
            closeModal();
            if (action === 'task' && global.TasksModule?.openTaskModal) global.TasksModule.openTaskModal();
            else if (action === 'transaction' && global.FinanceModule?.openTransactionModal) global.FinanceModule.openTransactionModal();
            else if (action === 'event' && global.CalendarModule?.openEventModal) global.CalendarModule.openEventModal();
            else if (action === 'shopping' && global.HomeModule?.openShoppingModal) global.HomeModule.openShoppingModal();
            else if (action === 'note' && global.NotesModule?.openNoteModal) global.NotesModule.openNoteModal();
            else if (action === 'reminder' && global.DashboardModule?.openReminderModal) global.DashboardModule.openReminderModal();
          };
        });
      }
    });
  }

  /* ---------------- Üst Çubuk & Badge Güncelleme ---------------- */
  async function refreshGlobalIndicators() {
    const demoPill = document.getElementById('demoPill');
    if (demoPill) {
      demoPill.classList.toggle('hidden', !SettingsStore.get('demoActive'));
    }
    try {
      const tasks = await NexusDB.list('tasks');
      const today = NexusDateUtil.isoDateOffset(0);
      const pendingToday = tasks.filter((t) => !t.completed && (!t.dueDate || t.dueDate <= today)).length;
      const badge = document.getElementById('navTaskBadge');
      if (badge) {
        badge.textContent = pendingToday;
        badge.classList.toggle('hidden', pendingToday === 0);
      }
    } catch {}
  }

  function applyTheme() {
    const theme = SettingsStore.get('accentTheme') || 'cyan';
    const mode = SettingsStore.get('colorMode') || 'dark';
    const reduced = Boolean(SettingsStore.get('reducedMotion'));
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-mode', mode);
    document.documentElement.setAttribute('data-reduced-motion', reduced ? 'true' : 'false');
  }

  /* ---------------- Router ---------------- */
  async function navigate(route, { updateHash = true } = {}) {
    if (!ROUTES[route]) route = 'dashboard';
    currentRoute = route;

    if (updateHash && location.hash !== `#${route}`) {
      history.replaceState(null, '', `#${route}`);
    }

    // Active nav states
    document.querySelectorAll('.nav-item, .bottom-nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.route === route);
    });

    // Close mobile drawer
    document.getElementById('sidebar')?.classList.remove('mobile-open');

    const meta = ROUTES[route];
    const titleEl = document.getElementById('pageTitle');
    const subEl = document.getElementById('pageSubtitle');
    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.subtitle;

    destroyCharts();

    const container = document.getElementById('viewContainer');
    if (!container) return;

    const mod = global[meta.module];
    if (!mod || typeof mod.render !== 'function') {
      container.innerHTML = `<div class="card empty-state"><p>Modül yüklenemedi: ${esc(route)}</p></div>`;
      return;
    }

    container.classList.remove('view-enter');
    void container.offsetWidth;
    container.classList.add('view-enter');

    try {
      await mod.render(container);
    } catch (err) {
      console.error(`Modül hatası (${route}):`, err);
      container.innerHTML = `
        <div class="card empty-state">
          <i data-lucide="alert-triangle"></i>
          <p>Bu ekran yüklenirken bir hata oluştu.</p>
          <small>${esc(err.message || err)}</small>
        </div>
      `;
    }
    refreshIcons();
    refreshGlobalIndicators();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function rerenderCurrent() {
    return navigate(currentRoute, { updateHash: false });
  }

  function getCurrentRoute() {
    return currentRoute;
  }

  /* ---------------- Canlı Saat (Üst Çubuk) ---------------- */
  function startClockTicker() {
    const tick = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      const topClock = document.getElementById('topbarClock');
      if (topClock) topClock.textContent = `${hh}:${mm}:${ss}`;

      const heroClock = document.getElementById('heroClockDisplay');
      if (heroClock) {
        heroClock.innerHTML = `${hh}:${mm}<span class="hero-clock-sec">${ss}</span>`;
      }
      const heroDate = document.getElementById('heroDateDisplay');
      if (heroDate) {
        heroDate.textContent = `${now.getDate()} ${TR_MONTHS[now.getMonth()]} ${now.getFullYear()}, ${TR_DAYS[now.getDay()]}`;
      }
    };
    tick();
    setInterval(tick, 1000);
  }

  /* ---------------- PWA & Offline Desteği ---------------- */
  function initPWA() {
    const updateOnline = () => {
      document.body.classList.toggle('is-offline', !navigator.onLine);
    };
    window.addEventListener('online', () => {
      updateOnline();
      toast('İnternet bağlantısı yeniden kuruldu.', 'success');
    });
    window.addEventListener('offline', () => {
      updateOnline();
      toast('Çevrimdışı moda geçildi. Verileriniz tarayıcıda güvende.', 'warning');
    });
    updateOnline();

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      document.getElementById('installPwaBtn')?.classList.remove('hidden');
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      document.getElementById('installPwaBtn')?.classList.add('hidden');
      toast('NEXUS cihazınıza yüklendi!', 'success');
    });

    const installBtn = document.getElementById('installPwaBtn');
    if (installBtn) {
      installBtn.addEventListener('click', () => triggerInstall());
    }

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service Worker kaydı atlandı:', err);
      });
    }
  }

  async function triggerInstall() {
    if (!deferredInstallPrompt) {
      toast('Tarayıcı menüsünden "Ana ekrana ekle" veya "Uygulamayı yükle" seçeneğini kullanabilirsiniz.', 'info', 4500);
      return false;
    }
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    document.getElementById('installPwaBtn')?.classList.add('hidden');
    return outcome === 'accepted';
  }

  function canInstallPWA() {
    return Boolean(deferredInstallPrompt);
  }

  /* ---------------- Uygulama Başlatma ---------------- */
  async function boot() {
    applyTheme();

    const sidebar = document.getElementById('sidebar');
    if (SettingsStore.get('sidebarCollapsed')) {
      sidebar?.classList.add('collapsed');
      document.body.classList.add('sidebar-collapsed');
    }

    document.getElementById('sidebarCollapseBtn')?.addEventListener('click', () => {
      const collapsed = sidebar.classList.toggle('collapsed');
      document.body.classList.toggle('sidebar-collapsed', collapsed);
      SettingsStore.set({ sidebarCollapsed: collapsed });
    });

    document.getElementById('voiceAssistantBtn')?.addEventListener('click', () => {
      global.NexusAssistant?.openAssistantModal?.();
    });

    document.getElementById('themeModeBtn')?.addEventListener('click', () => {
      const next = SettingsStore.get('colorMode') === 'light' ? 'dark' : 'light';
      SettingsStore.set({ colorMode: next });
      applyTheme();
      toast(next === 'light' ? 'Açık moda geçildi.' : 'Koyu moda geçildi.', 'info');
    });

    document.getElementById('newsTickerLabelBtn')?.addEventListener('click', () => {
      global.NexusNews?.openNewsModal?.();
    });

    document.getElementById('cmdPaletteBtn')?.addEventListener('click', openCommandPalette);

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCommandPalette();
      }
    });

    document.getElementById('mobileMenuBtn')?.addEventListener('click', () => {
      sidebar?.classList.toggle('mobile-open');
    });

    document.getElementById('mobileBackdrop')?.addEventListener('click', () => {
      sidebar?.classList.remove('mobile-open');
    });

    document.querySelectorAll('[data-route]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.route));
    });

    document.getElementById('quickAddBtn')?.addEventListener('click', openQuickAddMenu);

    document.getElementById('demoPill')?.addEventListener('click', () => navigate('settings'));

    window.addEventListener('hashchange', () => {
      const target = location.hash.replace('#', '');
      if (ROUTES[target] && target !== currentRoute) {
        navigate(target, { updateHash: false });
      }
    });

    initPWA();
    startClockTicker();

    try {
      await NexusDB.init({ autoSeed: true });
    } catch (err) {
      console.error('Veritabanı başlatma hatası:', err);
      toast('IndexedDB başlatılamadı. Tarayıcı gizlilik ayarlarını kontrol edin.', 'error', 5000);
    }

    const initialRoute = location.hash.replace('#', '');
    await navigate(ROUTES[initialRoute] ? initialRoute : 'dashboard', { updateHash: false });
    global.NexusNews?.renderTicker?.();
  }

  /* ---------------- Raycast / Linear Tarzı Command Palette (Ctrl+K) ---------------- */
  function openCommandPalette() {
    closeModal();
    const root = document.getElementById('modalRoot');
    if (!root) return;

    const commands = [
      ...Object.entries(ROUTES).map(([route, meta]) => ({
        label: `Git: ${meta.title}`,
        hint: meta.subtitle,
        kbd: 'Sayfa',
        run: () => navigate(route)
      })),
      { label: 'Hızlı Ekle: Yeni Görev', hint: 'Görev oluştur', kbd: 'İşlem', run: () => global.TasksModule?.openTaskModal?.() },
      { label: 'Hızlı Ekle: Gelir / Gider', hint: 'Finans kaydı ekle', kbd: 'İşlem', run: () => global.FinanceModule?.openTransactionModal?.() },
      { label: 'Hızlı Ekle: Takvim Etkinliği', hint: 'Etkinlik planla', kbd: 'İşlem', run: () => global.CalendarModule?.openEventModal?.() },
      { label: 'Hızlı Ekle: Mailden Takvime Aktar', hint: '.ics / .eml / Gmail', kbd: 'Mail', run: () => global.CalendarModule?.openMailImportModal?.() },
      { label: 'Hızlı Ekle: Yeni Belge', hint: 'Belgeler kasasına ekle', kbd: 'Kasa', run: () => global.DocumentsModule?.openDocModal?.() },
      { label: 'Aç: Gemini Sesli Asistan', hint: 'Sesle veya yazıyla komut ver', kbd: 'AI', run: () => global.NexusAssistant?.openAssistantModal?.() },
      {
        label: 'Görünüm: Koyu / Açık Mod Değiştir',
        hint: 'Tema modunu anında değiştir',
        kbd: 'Tema',
        run: () => {
          const next = SettingsStore.get('colorMode') === 'light' ? 'dark' : 'light';
          SettingsStore.set({ colorMode: next });
          applyTheme();
          toast(next === 'light' ? 'Açık moda geçildi.' : 'Koyu moda geçildi.', 'info');
        }
      },
      { label: 'Aç: TV Modu (Geniş Ekran)', hint: 'tv.html arayüzüne geç', kbd: 'TV', run: () => { location.href = './tv.html'; } }
    ];

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="cmd-palette-box" role="dialog" aria-modal="true" aria-label="Komut Paleti">
        <div class="cmd-input-wrap">
          <i data-lucide="search" style="width:18px;height:18px;color:var(--accent-1-bright);"></i>
          <input class="cmd-input" id="cmdSearchInput" placeholder="Modül veya komut ara... (Esc ile kapat)" autofocus />
          <span class="kbd-chip">ESC</span>
        </div>
        <div class="cmd-list" id="cmdList"></div>
      </div>
    `;
    root.appendChild(backdrop);
    refreshIcons(backdrop);

    const inputEl = backdrop.querySelector('#cmdSearchInput');
    const listEl = backdrop.querySelector('#cmdList');
    let selectedIdx = 0;

    const renderList = (q = '') => {
      const filtered = commands.filter((c) => `${c.label} ${c.hint} ${c.kbd}`.toLowerCase().includes(q.toLowerCase()));
      selectedIdx = Math.max(0, Math.min(selectedIdx, filtered.length - 1));
      listEl.innerHTML = filtered.length ? filtered.map((c, idx) => `
        <button class="cmd-item ${idx === selectedIdx ? 'selected' : ''}" type="button" data-cmd-idx="${idx}">
          <div>
            <div style="font-weight:600;">${esc(c.label)}</div>
            <div style="font-size:11.5px;color:var(--text-muted);">${esc(c.hint)}</div>
          </div>
          <span class="kbd-chip">${esc(c.kbd)}</span>
        </button>
      `).join('') : '<div class="empty-state" style="padding:20px;"><p>Eşleşen komut yok.</p></div>';

      listEl.querySelectorAll('[data-cmd-idx]').forEach((b) => {
        b.onclick = () => {
          const cmd = filtered[Number(b.dataset.cmdIdx)];
          closeModal();
          cmd?.run();
        };
      });
    };

    renderList('');
    inputEl.focus();
    inputEl.addEventListener('input', () => {
      selectedIdx = 0;
      renderList(inputEl.value);
    });
    inputEl.addEventListener('keydown', (e) => {
      const filtered = commands.filter((c) => `${c.label} ${c.hint} ${c.kbd}`.toLowerCase().includes(inputEl.value.toLowerCase()));
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedIdx = (selectedIdx + 1) % Math.max(1, filtered.length);
        renderList(inputEl.value);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedIdx = (selectedIdx - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length);
        renderList(inputEl.value);
      } else if (e.key === 'Enter' && filtered[selectedIdx]) {
        e.preventDefault();
        const cmd = filtered[selectedIdx];
        closeModal();
        cmd.run();
      }
    });

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    const escH = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        document.removeEventListener('keydown', escH);
      }
    };
    document.addEventListener('keydown', escH);
    backdrop._escHandler = escH;
  }

  global.NexusApp = {
    ROUTES,
    TR_DAYS,
    TR_MONTHS,
    TR_MONTHS_SHORT,
    CITY_PRESETS,
    esc,
    formatMoney,
    formatDateTR,
    formatShortDateTR,
    daysUntil,
    getGreeting,
    getMonthKey,
    currentMonthKey,
    monthLabel,
    priorityMeta,
    recurrenceLabel,
    nextRecurringDate,
    refreshIcons,
    createChart,
    destroyCharts,
    toast,
    openModal,
    closeModal,
    confirmDialog,
    fetchWeather,
    mapWeatherCode,
    refreshGlobalIndicators,
    applyTheme,
    navigate,
    rerenderCurrent,
    getCurrentRoute,
    triggerInstall,
    canInstallPWA
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
