/**
 * NEXUS – Dedicated TV Mode Controller (tv.js)
 * Uzaktan kumanda yön tuşları (D-Pad / Keyboard) tam desteği.
 */
(function (global) {
  'use strict';

  const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const TR_MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

  // Focus state: grid of zones for D-pad navigation
  // zone: 'header' | 'tasks' | 'events' | 'reminders' | 'shopping'
  const ZONES = ['header', 'tasks', 'events', 'reminders', 'shopping'];
  let activeZoneIdx = 1;
  let activeItemIdx = 0;

  function esc(str) {
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatShort(iso) {
    if (!iso) return '';
    const d = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.getDate()} ${TR_MONTHS_SHORT[d.getMonth()]}`;
  }

  function refreshIcons() {
    if (global.lucide && typeof global.lucide.createIcons === 'function') {
      global.lucide.createIcons();
    }
  }

  function showTvToast(msg) {
    document.querySelectorAll('.tv-toast').forEach((el) => el.remove());
    const t = document.createElement('div');
    t.className = 'tv-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  /* ---------------- Saat & Tarih ---------------- */
  function startClock() {
    const update = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      const clock = document.getElementById('tvClock');
      if (clock) clock.innerHTML = `${hh}:${mm}<span class="tv-clock-sec">${ss}</span>`;
      const dateEl = document.getElementById('tvDate');
      if (dateEl) dateEl.textContent = `${now.getDate()} ${TR_MONTHS[now.getMonth()]} ${now.getFullYear()}, ${TR_DAYS[now.getDay()]}`;
    };
    update();
    setInterval(update, 1000);
  }

  /* ---------------- Hava Durumu ---------------- */
  function mapCode(code) {
    if (code === 0) return { label: 'Açık & Güneşli', icon: 'sun' };
    if ([1, 2].includes(code)) return { label: 'Az Bulutlu', icon: 'cloud-sun' };
    if (code === 3) return { label: 'Çok Bulutlu', icon: 'cloud' };
    if ([45, 48].includes(code)) return { label: 'Sisli', icon: 'cloud-fog' };
    if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return { label: 'Yağmurlu', icon: 'cloud-rain' };
    if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: 'Karlı', icon: 'cloud-snow' };
    if ([95, 96, 99].includes(code)) return { label: 'Fırtınalı', icon: 'cloud-lightning' };
    return { label: 'Parçalı Bulutlu', icon: 'cloud-sun' };
  }

  async function loadWeather() {
    const city = SettingsStore.get('city') || 'İstanbul';
    const lat = SettingsStore.get('latitude') ?? 41.0082;
    const lon = SettingsStore.get('longitude') ?? 28.9784;
    const apply = (w) => {
      document.getElementById('tvWeatherCity').textContent = w.city || city;
      document.getElementById('tvWeatherTemp').textContent = `${w.temp}°`;
      document.getElementById('tvWeatherDesc').textContent = w.label;
      document.getElementById('tvFeels').textContent = `${w.feelsLike}°`;
      document.getElementById('tvHum').textContent = `${w.humidity}%`;
      document.getElementById('tvWind').textContent = `${w.wind} km/s`;
      const ic = document.getElementById('tvWeatherIcon');
      if (ic) {
        ic.innerHTML = `<i data-lucide="${esc(w.icon || 'cloud-sun')}"></i>`;
        refreshIcons();
      }
    };

    const cached = SettingsStore.getWeatherCache();
    if (cached) apply(cached);

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP error');
      const json = await res.json();
      const cur = json.current || {};
      const info = mapCode(cur.weather_code ?? 2);
      const data = {
        city,
        temp: Math.round(cur.temperature_2m ?? 12),
        feelsLike: Math.round(cur.apparent_temperature ?? 11),
        humidity: Math.round(cur.relative_humidity_2m ?? 60),
        wind: Math.round(cur.wind_speed_10m ?? 14),
        label: info.label,
        icon: info.icon
      };
      SettingsStore.setWeatherCache(data);
      apply(data);
    } catch {
      if (!cached) {
        apply({ city, temp: 11, feelsLike: 9, humidity: 68, wind: 16, label: 'Parçalı Bulutlu (Çevrimdışı)', icon: 'cloud-sun' });
      }
    }
  }

  /* ---------------- Veri Yükleme & Render ---------------- */
  async function loadData(notify = false) {
    const today = NexusDateUtil.isoDateOffset(0);
    const [tasks, events, reminders, shopping] = await Promise.all([
      NexusDB.list('tasks'),
      NexusDB.list('events'),
      NexusDB.list('reminders'),
      NexusDB.list('shopping')
    ]);

    const todayTasks = tasks
      .filter((t) => !t.dueDate || t.dueDate <= today)
      .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99'));

    const upcomingEvents = events
      .filter((e) => e.date >= today)
      .sort((a, b) => `${a.date} ${a.startTime || ''}`.localeCompare(`${b.date} ${b.startTime || ''}`))
      .slice(0, 10);

    const remList = reminders
      .sort((a, b) => Number(a.done) - Number(b.done) || `${a.date || ''} ${a.time || ''}`.localeCompare(`${b.date || ''} ${b.time || ''}`))
      .slice(0, 8);

    const shopList = shopping
      .sort((a, b) => Number(a.checked) - Number(b.checked) || Number(b.urgent) - Number(a.urgent))
      .slice(0, 10);

    document.getElementById('tvTasksCount').textContent = todayTasks.filter((t) => !t.completed).length;
    document.getElementById('tvEventsCount').textContent = upcomingEvents.length;
    document.getElementById('tvRemCount').textContent = remList.filter((r) => !r.done).length;
    document.getElementById('tvShopCount').textContent = shopList.filter((s) => !s.checked).length;

    document.getElementById('tvTasksList').innerHTML = todayTasks.length ? todayTasks.map((t) => `
      <div class="tv-item ${t.completed ? 'done' : ''}" data-tv-zone="tasks" data-action="toggle-task" data-id="${esc(t.id)}" tabindex="-1">
        <span class="tv-check">${t.completed ? '<i data-lucide="check" style="width:18px;height:18px;"></i>' : ''}</span>
        <div class="tv-item-main">
          <div class="tv-item-title">${esc(t.title)}</div>
          <div class="tv-item-sub">${t.dueTime ? esc(t.dueTime) + ' • ' : ''}${esc(t.category || 'Genel')}</div>
        </div>
        <span class="tv-prio ${esc(t.priority || 'medium')}"></span>
      </div>
    `).join('') : '<div class="tv-empty">Bugün için görev yok.</div>';

    document.getElementById('tvEventsList').innerHTML = upcomingEvents.length ? upcomingEvents.map((e) => `
      <div class="tv-item" data-tv-zone="events" data-action="info-event" data-title="${esc(e.title)}" data-info="${esc((e.date === today ? 'Bugün' : formatShort(e.date)) + (e.startTime ? ' ' + e.startTime : '') + (e.location ? ' • ' + e.location : ''))}" tabindex="-1">
        <span style="width:8px;height:36px;border-radius:99px;background:${esc(e.color || '#22d3ee')};flex-shrink:0;"></span>
        <div class="tv-item-main">
          <div class="tv-item-title">${esc(e.title)}</div>
          <div class="tv-item-sub">${e.date === today ? 'Bugün' : formatShort(e.date)} ${esc(e.startTime || '')}${e.location ? ' • ' + esc(e.location) : ''}</div>
        </div>
      </div>
    `).join('') : '<div class="tv-empty">Yaklaşan etkinlik yok.</div>';

    document.getElementById('tvRemList').innerHTML = remList.length ? remList.map((r) => `
      <div class="tv-item ${r.done ? 'done' : ''}" data-tv-zone="reminders" data-action="toggle-rem" data-id="${esc(r.id)}" tabindex="-1">
        <span class="tv-check">${r.done ? '<i data-lucide="check" style="width:16px;height:16px;"></i>' : ''}</span>
        <div class="tv-item-main">
          <div class="tv-item-title">${esc(r.title)}</div>
          <div class="tv-item-sub">${r.date === today ? 'Bugün' : formatShort(r.date)} ${esc(r.time || '')}</div>
        </div>
      </div>
    `).join('') : '<div class="tv-empty">Hatırlatma yok.</div>';

    document.getElementById('tvShopList').innerHTML = shopList.length ? shopList.map((s) => `
      <div class="tv-item ${s.checked ? 'done' : ''}" data-tv-zone="shopping" data-action="toggle-shop" data-id="${esc(s.id)}" tabindex="-1">
        <span class="tv-check">${s.checked ? '<i data-lucide="check" style="width:16px;height:16px;"></i>' : ''}</span>
        <div class="tv-item-main">
          <div class="tv-item-title">${esc(s.name)}</div>
          <div class="tv-item-sub">${s.quantity || 1} ${esc(s.unit || 'Adet')}${s.urgent ? ' • ACİL' : ''}</div>
        </div>
      </div>
    `).join('') : '<div class="tv-empty">Alışveriş listesi boş.</div>';

    const status = document.getElementById('tvStatusText');
    const now = new Date();
    if (status) {
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      status.textContent = `Son güncelleme: ${hh}:${mm} • IndexedDB Aktif${SettingsStore.get('demoActive') ? ' (Demo Veri)' : ''}`;
    }

    bindItemClicks();
    refreshIcons();
    applyFocus();
    if (notify) showTvToast('TV ekranı güncellendi');
  }

  /* ---------------- Kumanda / D-Pad Navigasyonu ---------------- */
  function getZoneElements(zoneName) {
    if (zoneName === 'header') {
      return Array.from(document.querySelectorAll('[data-tv-focusable="true"]'));
    }
    return Array.from(document.querySelectorAll(`[data-tv-zone="${zoneName}"]`));
  }

  function applyFocus() {
    document.querySelectorAll('.tv-focused').forEach((el) => el.classList.remove('tv-focused'));
    document.querySelectorAll('.tv-panel-active').forEach((el) => el.classList.remove('tv-panel-active'));

    const zone = ZONES[activeZoneIdx];
    const els = getZoneElements(zone);
    if (zone !== 'header') {
      document.querySelector(`[data-panel="${zone}"]`)?.classList.add('tv-panel-active');
    }
    if (!els.length) return;
    activeItemIdx = Math.max(0, Math.min(activeItemIdx, els.length - 1));
    const target = els[activeItemIdx];
    target.classList.add('tv-focused');
    target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  async function activateElement(el) {
    if (!el) return;
    if (el.id === 'tvRefreshBtn') {
      await loadWeather();
      await loadData(true);
      return;
    }
    if (el.id === 'tvFullscreenBtn') {
      toggleFullscreen();
      return;
    }
    if (el.id === 'tvBackBtn') {
      location.href = './index.html';
      return;
    }

    const action = el.dataset.action;
    const id = el.dataset.id;
    if (action === 'toggle-task' && id) {
      const t = await NexusDB.get('tasks', id);
      if (t) {
        await NexusDB.update('tasks', { ...t, completed: !t.completed, completedAt: !t.completed ? new Date().toISOString() : null });
        showTvToast(!t.completed ? 'Görev tamamlandı ✓' : 'Görev tekrar açıldı');
        await loadData();
      }
    } else if (action === 'toggle-rem' && id) {
      const r = await NexusDB.get('reminders', id);
      if (r) {
        await NexusDB.update('reminders', { ...r, done: !r.done });
        showTvToast(!r.done ? 'Hatırlatma kapatıldı ✓' : 'Hatırlatma tekrar açıldı');
        await loadData();
      }
    } else if (action === 'toggle-shop' && id) {
      const s = await NexusDB.get('shopping', id);
      if (s) {
        await NexusDB.update('shopping', { ...s, checked: !s.checked });
        showTvToast(!s.checked ? 'Ürün alındı olarak işaretlendi ✓' : 'İşaret kaldırıldı');
        await loadData();
      }
    } else if (action === 'info-event') {
      showTvToast(`${el.dataset.title} — ${el.dataset.info}`);
    }
  }

  function bindItemClicks() {
    document.querySelectorAll('[data-tv-zone]').forEach((el) => {
      el.onclick = () => {
        const z = ZONES.indexOf(el.dataset.tvZone);
        if (z >= 0) {
          activeZoneIdx = z;
          activeItemIdx = getZoneElements(el.dataset.tvZone).indexOf(el);
          applyFocus();
        }
        activateElement(el);
      };
    });
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  function handleKeyDown(e) {
    const key = e.key;
    const zone = ZONES[activeZoneIdx];
    const els = getZoneElements(zone);

    if (key === 'ArrowDown') {
      e.preventDefault();
      if (zone === 'header') {
        activeZoneIdx = 1; // tasks
        activeItemIdx = 0;
      } else if (activeItemIdx < els.length - 1) {
        activeItemIdx++;
      } else if (zone === 'reminders') {
        activeZoneIdx = ZONES.indexOf('shopping');
        activeItemIdx = 0;
      }
      applyFocus();
    } else if (key === 'ArrowUp') {
      e.preventDefault();
      if (zone === 'shopping' && activeItemIdx === 0) {
        activeZoneIdx = ZONES.indexOf('reminders');
        const rEls = getZoneElements('reminders');
        activeItemIdx = Math.max(0, rEls.length - 1);
      } else if (activeItemIdx > 0) {
        activeItemIdx--;
      } else if (zone !== 'header') {
        activeZoneIdx = 0;
        activeItemIdx = 0;
      }
      applyFocus();
    } else if (key === 'ArrowRight') {
      e.preventDefault();
      if (zone === 'header') {
        activeItemIdx = Math.min(els.length - 1, activeItemIdx + 1);
      } else if (zone === 'tasks') {
        activeZoneIdx = ZONES.indexOf('events');
        activeItemIdx = 0;
      } else if (zone === 'events') {
        activeZoneIdx = ZONES.indexOf('reminders');
        activeItemIdx = 0;
      }
      applyFocus();
    } else if (key === 'ArrowLeft') {
      e.preventDefault();
      if (zone === 'header') {
        activeItemIdx = Math.max(0, activeItemIdx - 1);
      } else if (zone === 'events') {
        activeZoneIdx = ZONES.indexOf('tasks');
        activeItemIdx = 0;
      } else if (zone === 'reminders' || zone === 'shopping') {
        activeZoneIdx = ZONES.indexOf('events');
        activeItemIdx = 0;
      }
      applyFocus();
    } else if (key === 'Enter' || key === ' ') {
      if (els[activeItemIdx]) {
        e.preventDefault();
        activateElement(els[activeItemIdx]);
      }
    } else if (key === 'f' || key === 'F') {
      toggleFullscreen();
    } else if (key === 'r' || key === 'R') {
      loadWeather();
      loadData(true);
    } else if (key === 'Escape' || key === 'Backspace' || key === 'd' || key === 'D') {
      location.href = './index.html';
    }
  }

  /* ---------------- OLED Piksel Kaydırma ---------------- */
  function startPixelShift() {
    if (!SettingsStore.get('tvPixelShift')) return;
    const stage = document.getElementById('tvStage');
    const offsets = [[0, 0], [3, 2], [-3, 2], [-2, -3], [2, -2]];
    let i = 0;
    setInterval(() => {
      i = (i + 1) % offsets.length;
      if (stage) stage.style.transform = `translate(${offsets[i][0]}px, ${offsets[i][1]}px)`;
    }, 60000);
  }

  async function boot() {
    startClock();
    document.getElementById('tvRefreshBtn')?.addEventListener('click', async () => {
      await loadWeather();
      await loadData(true);
    });
    document.getElementById('tvFullscreenBtn')?.addEventListener('click', toggleFullscreen);
    document.addEventListener('keydown', handleKeyDown);

    try {
      await NexusDB.init({ autoSeed: true });
    } catch (err) {
      console.error('TV DB error:', err);
    }

    await loadData(false);
    await loadWeather();
    startPixelShift();

    // 5 dakikada bir verileri ve hava durumunu yenile
    setInterval(() => loadData(false), 5 * 60 * 1000);
    setInterval(() => loadWeather(), 20 * 60 * 1000);

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
