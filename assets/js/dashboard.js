/**
 * NEXUS – Dashboard Module (dashboard.js)
 * Widget sistemi: Gizleme, gösterme, sürükle-bırak ve buton ile sıralama.
 */
(function (global) {
  'use strict';

  const WIDGET_LABELS = {
    hero: { label: 'Saat, Tarih & Karşılama', icon: 'clock' },
    weather: { label: 'Hava Durumu', icon: 'cloud-sun' },
    provinces: { label: 'Türkiye 81 İl Veri Merkezi', icon: 'map' },
    summary: { label: 'Günün Özeti', icon: 'activity' },
    finance: { label: 'Aylık Gelir & Gider', icon: 'wallet' },
    tasks: { label: 'Bugünkü Görevler', icon: 'check-square' },
    events: { label: 'Yaklaşan Etkinlikler', icon: 'calendar-days' },
    reminders: { label: 'Hatırlatmalar', icon: 'bell' },
    shopping: { label: 'Alışveriş Listesi', icon: 'shopping-cart' },
    notes: { label: 'Hızlı Notlar', icon: 'sticky-note' },
    custom: { label: 'Özel Widget\'larım', icon: 'sparkles' }
  };

  let editMode = false;
  let draggedWidgetId = null;

  async function render(container) {
    const app = global.NexusApp;
    const today = NexusDateUtil.isoDateOffset(0);
    const curMonth = app.currentMonthKey();

    const [tasks, events, transactions, notes, shopping, reminders, inventory, customWidgets] = await Promise.all([
      NexusDB.list('tasks'),
      NexusDB.list('events'),
      NexusDB.list('transactions'),
      NexusDB.list('notes'),
      NexusDB.list('shopping'),
      NexusDB.list('reminders'),
      NexusDB.list('inventory'),
      NexusDB.list('customWidgets')
    ]);

    const todayTasks = tasks
      .filter((t) => !t.dueDate || t.dueDate <= today)
      .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99'));

    const completedTodayCount = todayTasks.filter((t) => t.completed).length;
    const pendingTodayCount = todayTasks.filter((t) => !t.completed).length;

    const upcomingEvents = events
      .filter((e) => e.date >= today)
      .sort((a, b) => `${a.date} ${a.startTime || ''}`.localeCompare(`${b.date} ${b.startTime || ''}`))
      .slice(0, 5);

    const monthTx = transactions.filter((t) => app.getMonthKey(t.date) === curMonth);
    const monthIncome = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0);
    const monthExpense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0);
    const monthNet = monthIncome - monthExpense;

    const lowStockCount = inventory.filter((i) => Number(i.quantity) <= Number(i.minQuantity || 0)).length;
    const openReminders = reminders
      .sort((a, b) => Number(a.done) - Number(b.done) || `${a.date || ''} ${a.time || ''}`.localeCompare(`${b.date || ''} ${b.time || ''}`))
      .slice(0, 5);
    const openShopping = shopping
      .sort((a, b) => Number(a.checked) - Number(b.checked) || Number(b.urgent) - Number(a.urgent))
      .slice(0, 6);
    const pinnedNotes = notes
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, 4);

    const settings = SettingsStore.getAll();
    const order = settings.widgetOrder || SettingsStore.DEFAULT_WIDGET_ORDER;
    const hidden = new Set(settings.hiddenWidgets || []);

    const widgetTemplates = {
      hero: () => {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        const dateStr = `${now.getDate()} ${app.TR_MONTHS[now.getMonth()]} ${now.getFullYear()}, ${app.TR_DAYS[now.getDay()]}`;
        return `
          <div class="card hero-card">
            <div class="hero-top">
              <div>
                <div class="hero-greeting">${app.getGreeting()}</div>
                <h2 class="hero-name">${app.esc(settings.userName || 'Kullanıcı')}, kontrol sende.</h2>
              </div>
              <span class="badge cyan">
                <i data-lucide="sparkles" style="width:12px;height:12px;"></i>
                NEXUS
              </span>
            </div>
            <div>
              <div class="hero-clock" id="heroClockDisplay">${hh}:${mm}<span class="hero-clock-sec">${ss}</span></div>
              <div class="hero-date" id="heroDateDisplay">${dateStr}</div>
            </div>
            <div class="hero-chips">
              <span class="badge ${pendingTodayCount ? 'amber' : 'emerald'}">
                <i data-lucide="check-circle-2" style="width:12px;height:12px;"></i>
                ${pendingTodayCount} bekleyen görev
              </span>
              <span class="badge blue">
                <i data-lucide="calendar" style="width:12px;height:12px;"></i>
                ${upcomingEvents.length} yaklaşan etkinlik
              </span>
              ${lowStockCount > 0 ? `<span class="badge rose"><i data-lucide="package-open" style="width:12px;height:12px;"></i>${lowStockCount} düşük stok</span>` : ''}
            </div>
          </div>
        `;
      },

      weather: () => `
        <div class="card weather-card" id="weatherWidgetCard">
          <div class="card-header" style="margin-bottom:6px;">
            <h3 class="card-title"><i data-lucide="map-pin"></i><span id="wCity">${app.esc(settings.city || 'İstanbul')}</span></h3>
            <button class="icon-btn sm" type="button" id="refreshWeatherBtn" title="Hava durumunu yenile">
              <i data-lucide="refresh-cw"></i>
            </button>
          </div>
          <div class="weather-main">
            <div>
              <div class="weather-temp" id="wTemp">--°</div>
              <div class="weather-desc" id="wDesc">Yükleniyor...</div>
            </div>
            <div class="weather-icon-wrap" id="wIcon"><i data-lucide="cloud-sun"></i></div>
          </div>
          <div class="weather-metrics">
            <div class="weather-metric"><span>Hissedilen</span><strong id="wFeels">--°</strong></div>
            <div class="weather-metric"><span>Nem</span><strong id="wHum">--%</strong></div>
            <div class="weather-metric"><span>Rüzgar</span><strong id="wWind">-- km/s</strong></div>
          </div>
        </div>
      `,

      provinces: () => {
        const provs = global.TR_PROVINCES || [];
        return `
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title"><i data-lucide="map"></i>Türkiye 81 İl Anlık Veri &amp; Hava Durumu</h3>
                <p class="card-subtitle">Tüm 81 ilden birini seçerek ana şehir yapın veya anlık hava durumunu sorgulayın</p>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                <select class="select" id="dashProvinceSelect" style="width:200px;padding:7px 11px;">
                  ${provs.map((p) => `<option value="${p.plate}" ${p.name === settings.city ? 'selected' : ''}>${String(p.plate).padStart(2, '0')} - ${app.esc(p.name)}</option>`).join('')}
                </select>
                <button class="btn btn-primary btn-sm" type="button" id="fetchAllMajorProvBtn"><i data-lucide="cloud-download"></i>Büyükşehirleri Çek</button>
              </div>
            </div>
            <div class="province-pill-grid" id="provinceQuickGrid">
              ${[34, 6, 35, 16, 7, 1, 42, 61].map((pl) => {
                const p = provs.find((x) => x.plate === pl);
                if (!p) return '';
                return `
                  <div class="province-mini-card ${p.name === settings.city ? 'active' : ''}" data-pick-prov="${p.plate}">
                    <div>
                      <div style="font-size:11px;color:var(--text-muted);">Plaka ${String(p.plate).padStart(2, '0')}</div>
                      <strong style="font-size:13.5px;">${app.esc(p.name)}</strong>
                    </div>
                    <span class="mono text-cyan" data-prov-temp="${p.plate}" style="font-weight:700;font-size:15px;">--°</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      },

      summary: () => `
        <div class="summary-strip">
          <div class="summary-tile" data-goto="tasks">
            <div class="kpi-icon"><i data-lucide="check-square"></i></div>
            <div>
              <div class="summary-tile-val">${completedTodayCount}/${todayTasks.length}</div>
              <div class="summary-tile-lbl">Bugünkü Görev</div>
            </div>
          </div>
          <div class="summary-tile" data-goto="finance">
            <div class="kpi-icon emerald"><i data-lucide="trending-up"></i></div>
            <div>
              <div class="summary-tile-val text-emerald">${app.formatMoney(monthIncome)}</div>
              <div class="summary-tile-lbl">Aylık Gelir</div>
            </div>
          </div>
          <div class="summary-tile" data-goto="finance">
            <div class="kpi-icon rose"><i data-lucide="trending-down"></i></div>
            <div>
              <div class="summary-tile-val text-rose">${app.formatMoney(monthExpense)}</div>
              <div class="summary-tile-lbl">Aylık Gider</div>
            </div>
          </div>
          <div class="summary-tile" data-goto="home">
            <div class="kpi-icon amber"><i data-lucide="shopping-cart"></i></div>
            <div>
              <div class="summary-tile-val">${shopping.filter((s) => !s.checked).length}</div>
              <div class="summary-tile-lbl">Alınacak Ürün</div>
            </div>
          </div>
          <div class="summary-tile" data-goto="calendar">
            <div class="kpi-icon violet"><i data-lucide="bell-ring"></i></div>
            <div>
              <div class="summary-tile-val">${reminders.filter((r) => !r.done).length}</div>
              <div class="summary-tile-lbl">Aktif Hatırlatma</div>
            </div>
          </div>
        </div>
      `,

      finance: () => {
        const rate = monthIncome > 0 ? Math.round((monthNet / monthIncome) * 100) : 0;
        return `
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title"><i data-lucide="wallet"></i>Aylık Gelir &amp; Gider Özeti</h3>
                <p class="card-subtitle">${app.monthLabel(curMonth)} • Tasarruf oranı: <strong class="${rate >= 0 ? 'text-emerald' : 'text-rose'}">%${rate}</strong></p>
              </div>
              <button class="btn btn-sm" type="button" data-goto="finance">Detaylar</button>
            </div>
            <div class="grid-3 mb-3" style="gap:10px;">
              <div style="padding:12px;border-radius:13px;background:rgba(16,185,129,0.09);border:1px solid rgba(16,185,129,0.22);">
                <div class="text-muted" style="font-size:11.5px;">Gelir</div>
                <div class="tabular text-emerald" style="font-size:17px;font-weight:700;">${app.formatMoney(monthIncome)}</div>
              </div>
              <div style="padding:12px;border-radius:13px;background:rgba(244,63,94,0.09);border:1px solid rgba(244,63,94,0.22);">
                <div class="text-muted" style="font-size:11.5px;">Gider</div>
                <div class="tabular text-rose" style="font-size:17px;font-weight:700;">${app.formatMoney(monthExpense)}</div>
              </div>
              <div style="padding:12px;border-radius:13px;background:rgba(6,182,212,0.09);border:1px solid rgba(6,182,212,0.24);">
                <div class="text-muted" style="font-size:11.5px;">Net Bakiye</div>
                <div class="tabular ${monthNet >= 0 ? 'text-cyan' : 'text-rose'}" style="font-size:17px;font-weight:700;">${app.formatMoney(monthNet)}</div>
              </div>
            </div>
            <div class="chart-box sm">
              <canvas id="dashFinanceChart"></canvas>
            </div>
          </div>
        `;
      },

      tasks: () => `
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title"><i data-lucide="check-square"></i>Bugünkü Görevler</h3>
              <p class="card-subtitle">${completedTodayCount} tamamlandı • ${pendingTodayCount} bekliyor</p>
            </div>
            <button class="btn btn-sm" type="button" data-goto="tasks">Tümü</button>
          </div>
          <form class="inline-add-bar mb-3" id="dashQuickTaskForm">
            <input class="input" type="text" id="dashQuickTaskInput" placeholder="Bugüne hızlı görev ekle..." required />
            <button class="btn btn-primary btn-sm" type="submit"><i data-lucide="plus"></i></button>
          </form>
          <div class="list-stack">
            ${todayTasks.length ? todayTasks.slice(0, 5).map((t) => {
              const pm = app.priorityMeta(t.priority);
              return `
                <div class="list-item ${t.completed ? 'completed' : ''}">
                  <button class="check-circle ${t.completed ? 'checked' : ''}" type="button" data-toggle-task="${app.esc(t.id)}" aria-label="Görevi işaretle">
                    <i data-lucide="check"></i>
                  </button>
                  <div class="item-body">
                    <div class="item-title">${app.esc(t.title)}</div>
                    <div class="item-meta">
                      ${t.dueTime ? `<span>${app.esc(t.dueTime)}</span>` : ''}
                      <span>${app.esc(t.category || 'Genel')}</span>
                    </div>
                  </div>
                  <span class="badge ${pm.cls}">${pm.label}</span>
                  <button class="icon-btn sm" type="button" data-edit-dash-task="${app.esc(t.id)}" title="Düzenle"><i data-lucide="pencil"></i></button>
                </div>
              `;
            }).join('') : '<div class="empty-state" style="padding:18px;"><i data-lucide="party-popper"></i><p>Bugün için bekleyen görev yok!</p></div>'}
          </div>
        </div>
      `,

      events: () => `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="calendar-days"></i>Yaklaşan Etkinlikler</h3>
            <button class="btn btn-sm" type="button" data-goto="calendar">Takvim</button>
          </div>
          <div class="list-stack">
            ${upcomingEvents.length ? upcomingEvents.map((e) => `
              <div class="list-item">
                <span class="color-dot" style="background:${app.esc(e.color || '#06b6d4')};width:10px;height:10px;box-shadow:0 0 8px ${app.esc(e.color || '#06b6d4')};"></span>
                <div class="item-body">
                  <div class="item-title">${app.esc(e.title)}</div>
                  <div class="item-meta">
                    <span>${e.date === today ? 'Bugün' : app.formatShortDateTR(e.date)}</span>
                    ${e.startTime ? `<span>• ${app.esc(e.startTime)}</span>` : ''}
                    ${e.location ? `<span>• ${app.esc(e.location)}</span>` : ''}
                  </div>
                </div>
              </div>
            `).join('') : '<div class="empty-state" style="padding:18px;"><p>Yaklaşan etkinlik yok.</p></div>'}
          </div>
        </div>
      `,

      reminders: () => `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="bell"></i>Hatırlatmalar</h3>
            <button class="icon-btn sm" type="button" id="dashAddReminderBtn" title="Hatırlatma ekle"><i data-lucide="plus"></i></button>
          </div>
          <div class="list-stack">
            ${openReminders.length ? openReminders.map((r) => {
              const pm = app.priorityMeta(r.priority);
              return `
                <div class="list-item ${r.done ? 'completed' : ''}">
                  <button class="check-circle ${r.done ? 'checked' : ''}" type="button" data-toggle-rem="${app.esc(r.id)}">
                    <i data-lucide="check"></i>
                  </button>
                  <div class="item-body">
                    <div class="item-title">${app.esc(r.title)}</div>
                    <div class="item-meta">
                      <span>${r.date === today ? 'Bugün' : app.formatShortDateTR(r.date)} ${app.esc(r.time || '')}</span>
                      <span>• ${app.esc(r.category || 'Genel')}</span>
                    </div>
                  </div>
                  <span class="badge ${pm.cls}">${pm.label}</span>
                  <button class="icon-btn sm" type="button" data-edit-rem="${app.esc(r.id)}" title="Düzenle"><i data-lucide="pencil"></i></button>
                  <button class="icon-btn sm" type="button" data-del-rem="${app.esc(r.id)}" title="Sil"><i data-lucide="trash-2"></i></button>
                </div>
              `;
            }).join('') : '<div class="empty-state" style="padding:18px;"><p>Hatırlatma yok.</p></div>'}
          </div>
        </div>
      `,

      shopping: () => `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="shopping-cart"></i>Alışveriş Listesi</h3>
            <button class="btn btn-sm" type="button" data-goto="home">Tümü</button>
          </div>
          <form class="inline-add-bar mb-3" id="dashQuickShopForm">
            <input class="input" type="text" id="dashQuickShopInput" placeholder="Ürün ekle..." required />
            <button class="btn btn-primary btn-sm" type="submit"><i data-lucide="plus"></i></button>
          </form>
          <div class="list-stack">
            ${openShopping.length ? openShopping.map((s) => `
              <div class="list-item ${s.checked ? 'completed' : ''}">
                <button class="check-circle ${s.checked ? 'checked' : ''}" type="button" data-toggle-shop="${app.esc(s.id)}">
                  <i data-lucide="check"></i>
                </button>
                <div class="item-body">
                  <div class="item-title">${app.esc(s.name)}</div>
                  <div class="item-meta">
                    <span>${s.quantity || 1} ${app.esc(s.unit || 'Adet')}</span>
                    <span>• ${app.esc(s.category || 'Genel')}</span>
                  </div>
                </div>
                ${s.urgent ? '<span class="badge rose">Acil</span>' : ''}
              </div>
            `).join('') : '<div class="empty-state" style="padding:18px;"><p>Alışveriş listesi boş.</p></div>'}
          </div>
        </div>
      `,

      notes: () => `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="sticky-note"></i>Hızlı Notlar</h3>
            <div class="flex gap-2">
              <button class="btn btn-sm" type="button" id="dashQuickNoteBtn"><i data-lucide="plus"></i>Not Ekle</button>
              <button class="btn btn-sm" type="button" data-goto="notes">Tümü</button>
            </div>
          </div>
          <div class="notes-grid">
            ${pinnedNotes.length ? pinnedNotes.map((n) => `
              <div class="note-card" style="min-height:135px;border-top-color:${app.esc(n.color || '#06b6d4')};">
                <div class="flex items-center justify-between gap-2">
                  <strong style="font-size:14px;">${app.esc(n.title)}</strong>
                  ${n.pinned ? '<i data-lucide="pin" style="width:14px;height:14px;color:var(--accent-1-bright);"></i>' : ''}
                </div>
                <div class="note-content">${app.esc(n.content.length > 140 ? n.content.slice(0, 140) + '...' : n.content)}</div>
                <div class="note-tags">
                  <span class="badge cyan">${app.esc(n.category || 'Genel')}</span>
                  ${(n.tags || []).slice(0, 2).map((tg) => `<span class="badge">#${app.esc(tg)}</span>`).join('')}
                </div>
              </div>
            `).join('') : '<div class="empty-state"><p>Henüz not eklenmedi.</p></div>'}
          </div>
        </div>
      `,

      custom: () => `
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title"><i data-lucide="sparkles"></i>Özel Widget'larım</h3>
              <p class="card-subtitle">Kendi sayaç, geri sayım veya bilgi kartlarınızı ekleyin</p>
            </div>
            <button class="btn btn-primary btn-sm" type="button" id="addCustomWidgetBtn"><i data-lucide="plus"></i>Widget Ekle</button>
          </div>
          ${customWidgets.length ? `
            <div class="custom-widget-grid">
              ${customWidgets.map((cw) => {
                let bodyContent = '';
                if (cw.type === 'countdown') {
                  const days = app.daysUntil(cw.targetDate);
                  bodyContent = `
                    <div class="mono text-cyan" style="font-size:26px;font-weight:700;">${days === null ? '—' : days >= 0 ? `${days} gün` : `${Math.abs(days)} gün geçti`}</div>
                    <div class="text-muted" style="font-size:12px;">${app.esc(cw.value || '')} • ${app.formatDateTR(cw.targetDate)}</div>
                  `;
                } else if (cw.type === 'counter') {
                  const pct = cw.target ? Math.min(100, Math.round((Number(cw.current || 0) / Number(cw.target)) * 100)) : 0;
                  bodyContent = `
                    <div class="flex items-center justify-between gap-2 my-1">
                      <button class="icon-btn sm" type="button" data-cw-step="${app.esc(cw.id)}" data-delta="-1">-</button>
                      <strong class="mono" style="font-size:20px;">${cw.current || 0}${cw.target ? ` / ${cw.target}` : ''} <small class="text-muted">${app.esc(cw.unit || '')}</small></strong>
                      <button class="icon-btn sm" type="button" data-cw-step="${app.esc(cw.id)}" data-delta="1">+</button>
                    </div>
                    ${cw.target ? `<div class="progress mt-2"><div class="progress-bar" style="width:${pct}%;background:${app.esc(cw.color || '#06b6d4')};"></div></div>` : ''}
                  `;
                } else {
                  bodyContent = `<div style="font-size:13px;color:var(--text-secondary);white-space:pre-wrap;">${app.esc(cw.value || '')}</div>`;
                }
                return `
                  <div class="list-item" style="flex-direction:column;align-items:stretch;border-top:3px solid ${app.esc(cw.color || '#06b6d4')};">
                    <div class="flex items-center justify-between gap-2">
                      <strong style="font-size:13.5px;">${app.esc(cw.title)}</strong>
                      <div class="flex gap-1" style="gap:4px;">
                        <button class="icon-btn sm" type="button" data-cw-edit="${app.esc(cw.id)}"><i data-lucide="pencil"></i></button>
                        <button class="icon-btn sm" type="button" data-cw-del="${app.esc(cw.id)}"><i data-lucide="trash-2"></i></button>
                      </div>
                    </div>
                    ${bodyContent}
                  </div>
                `;
              }).join('')}
            </div>
          ` : '<div class="empty-state" style="padding:18px;"><p>Henüz özel widget eklemediniz.</p></div>'}
        </div>
      `
    };

    const visibleOrder = order.filter((id) => !hidden.has(id) && widgetTemplates[id]);

    container.innerHTML = `
      <div class="module-toolbar">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="badge cyan">
            <i data-lucide="layout-grid" style="width:12px;height:12px;"></i>
            ${visibleOrder.length}/${order.length} Widget Aktif
          </span>
          ${editMode ? '<span class="badge amber">Sürükle-bırak veya ok tuşlarıyla sıralayın</span>' : ''}
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button class="btn btn-sm ${editMode ? 'btn-primary' : ''}" type="button" id="toggleEditWidgetsBtn">
            <i data-lucide="${editMode ? 'check' : 'move'}"></i>
            ${editMode ? 'Düzenlemeyi Bitir' : 'Widget Düzenle'}
          </button>
          <button class="btn btn-sm" type="button" id="customizeWidgetsModalBtn">
            <i data-lucide="sliders-horizontal"></i>
            Gizle / Sırala
          </button>
          <a class="btn btn-sm" href="./tv.html">
            <i data-lucide="tv"></i>
            TV Modu
          </a>
        </div>
      </div>

      <div class="dashboard-grid ${editMode ? 'editing' : ''}" id="dashboardGrid">
        ${visibleOrder.map((id, idx) => `
          <div class="widget" data-widget="${id}" ${editMode ? 'draggable="true"' : ''}>
            <div class="widget-edit-bar">
              <button class="icon-btn sm" type="button" data-move-widget="${id}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Yukarı / Öne taşı">
                <i data-lucide="arrow-up"></i>
              </button>
              <button class="icon-btn sm" type="button" data-move-widget="${id}" data-dir="1" ${idx === visibleOrder.length - 1 ? 'disabled' : ''} title="Aşağı / Sona taşı">
                <i data-lucide="arrow-down"></i>
              </button>
              <button class="icon-btn sm" type="button" data-hide-widget="${id}" title="Widget'ı gizle">
                <i data-lucide="eye-off"></i>
              </button>
            </div>
            ${widgetTemplates[id]()}
          </div>
        `).join('')}
      </div>
    `;

    // Navigate tiles
    container.querySelectorAll('[data-goto]').forEach((el) => {
      el.addEventListener('click', () => app.navigate(el.dataset.goto));
    });

    // Edit mode toggle & customize modal
    document.getElementById('toggleEditWidgetsBtn')?.addEventListener('click', () => {
      editMode = !editMode;
      app.rerenderCurrent();
    });
    document.getElementById('customizeWidgetsModalBtn')?.addEventListener('click', openWidgetManagerModal);

    // Move & hide buttons
    container.querySelectorAll('[data-move-widget]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moveWidget(btn.dataset.moveWidget, Number(btn.dataset.dir));
        app.rerenderCurrent();
      });
    });
    container.querySelectorAll('[data-hide-widget]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const curHidden = new Set(SettingsStore.get('hiddenWidgets') || []);
        curHidden.add(btn.dataset.hideWidget);
        SettingsStore.set({ hiddenWidgets: Array.from(curHidden) });
        app.toast('Widget gizlendi. "Gizle / Sırala" menüsünden geri açabilirsiniz.', 'info');
        app.rerenderCurrent();
      });
    });

    // Drag and Drop reordering
    if (editMode) {
      const grid = document.getElementById('dashboardGrid');
      grid?.querySelectorAll('.widget').forEach((el) => {
        el.addEventListener('dragstart', () => {
          draggedWidgetId = el.dataset.widget;
          el.classList.add('dragging');
        });
        el.addEventListener('dragend', () => {
          el.classList.remove('dragging');
          grid.querySelectorAll('.widget').forEach((w) => w.classList.remove('drag-over'));
          draggedWidgetId = null;
        });
        el.addEventListener('dragover', (e) => {
          e.preventDefault();
          if (draggedWidgetId && draggedWidgetId !== el.dataset.widget) {
            el.classList.add('drag-over');
          }
        });
        el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
        el.addEventListener('drop', (e) => {
          e.preventDefault();
          el.classList.remove('drag-over');
          const targetId = el.dataset.widget;
          if (!draggedWidgetId || draggedWidgetId === targetId) return;
          const nextOrder = SettingsStore.get('widgetOrder').slice();
          const fromIdx = nextOrder.indexOf(draggedWidgetId);
          const toIdx = nextOrder.indexOf(targetId);
          if (fromIdx < 0 || toIdx < 0) return;
          const [moved] = nextOrder.splice(fromIdx, 1);
          nextOrder.splice(toIdx, 0, moved);
          SettingsStore.set({ widgetOrder: nextOrder });
          app.rerenderCurrent();
        });
      });
    }

    // Quick task add
    document.getElementById('dashQuickTaskForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('dashQuickTaskInput');
      const title = input.value.trim();
      if (!title) return;
      await NexusDB.add('tasks', {
        title,
        description: '',
        dueDate: today,
        dueTime: '',
        priority: 'medium',
        category: 'Genel',
        recurrence: 'none',
        completed: false
      });
      app.toast('Görev eklendi.', 'success');
      app.rerenderCurrent();
    });

    // Toggle task
    container.querySelectorAll('[data-toggle-task]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const task = await NexusDB.get('tasks', btn.dataset.toggleTask);
        if (!task) return;
        const nextDone = !task.completed;
        await NexusDB.update('tasks', { ...task, completed: nextDone, completedAt: nextDone ? new Date().toISOString() : null });
        if (nextDone && task.recurrence && task.recurrence !== 'none') {
          await NexusDB.add('tasks', {
            ...task,
            id: undefined,
            dueDate: app.nextRecurringDate(task.dueDate || today, task.recurrence),
            completed: false,
            completedAt: null
          });
          app.toast('Tekrarlanan görev tamamlandı ve bir sonraki kopyası oluşturuldu.', 'success');
        }
        app.rerenderCurrent();
      });
    });

    // Quick shopping add & toggle
    document.getElementById('dashQuickShopForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('dashQuickShopInput');
      const name = input.value.trim();
      if (!name) return;
      await NexusDB.add('shopping', { name, quantity: 1, unit: 'Adet', category: 'Genel', checked: false, urgent: false, price: 0 });
      app.toast('Alışveriş listesine eklendi.', 'success');
      app.rerenderCurrent();
    });
    container.querySelectorAll('[data-toggle-shop]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = await NexusDB.get('shopping', btn.dataset.toggleShop);
        if (!item) return;
        await NexusDB.update('shopping', { ...item, checked: !item.checked });
        app.rerenderCurrent();
      });
    });

    // Reminders
    document.getElementById('dashAddReminderBtn')?.addEventListener('click', () => openReminderModal());
    container.querySelectorAll('[data-edit-dash-task]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const t = await NexusDB.get('tasks', btn.dataset.editDashTask);
        if (t) global.TasksModule?.openTaskModal?.(t);
      });
    });
    container.querySelectorAll('[data-edit-rem]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = await NexusDB.get('reminders', btn.dataset.editRem);
        if (r) openReminderModal(r);
      });
    });
    container.querySelectorAll('[data-toggle-rem]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rem = await NexusDB.get('reminders', btn.dataset.toggleRem);
        if (!rem) return;
        await NexusDB.update('reminders', { ...rem, done: !rem.done });
        app.rerenderCurrent();
      });
    });
    container.querySelectorAll('[data-del-rem]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await NexusDB.remove('reminders', btn.dataset.delRem);
        app.toast('Hatırlatma silindi.', 'info');
        app.rerenderCurrent();
      });
    });

    // Quick Note button
    document.getElementById('dashQuickNoteBtn')?.addEventListener('click', () => {
      global.NotesModule?.openNoteModal?.();
    });

    // Weather fetch
    if (!hidden.has('weather')) {
      loadWeatherUI(false);
      document.getElementById('refreshWeatherBtn')?.addEventListener('click', () => loadWeatherUI(true));
    }

    // 81 Provinces widget events
    if (!hidden.has('provinces')) {
      const selectProv = async (plateNum) => {
        const p = (global.TR_PROVINCES || []).find((x) => x.plate === Number(plateNum));
        if (!p) return;
        SettingsStore.set({ city: p.name, latitude: p.lat, longitude: p.lon });
        localStorage.removeItem('nexus_weather_cache_v1');
        app.toast(`${p.name} seçildi, hava durumu güncelleniyor...`, 'info');
        app.rerenderCurrent();
      };
      document.getElementById('dashProvinceSelect')?.addEventListener('change', (e) => selectProv(e.target.value));
      container.querySelectorAll('[data-pick-prov]').forEach((card) => {
        card.addEventListener('click', () => selectProv(card.dataset.pickProv));
      });
      document.getElementById('fetchAllMajorProvBtn')?.addEventListener('click', async () => {
        const plates = [34, 6, 35, 16, 7, 1, 42, 61];
        const provs = (global.TR_PROVINCES || []).filter((p) => plates.includes(p.plate));
        for (const p of provs) {
          try {
            const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&current=temperature_2m`);
            const j = await res.json();
            const el = container.querySelector(`[data-prov-temp="${p.plate}"]`);
            if (el && j.current) el.textContent = `${Math.round(j.current.temperature_2m)}°`;
          } catch {}
        }
        app.toast('Büyükşehir sıcaklıkları güncellendi.', 'success');
      });
    }

    // Custom widgets events
    document.getElementById('addCustomWidgetBtn')?.addEventListener('click', () => openCustomWidgetModal());
    container.querySelectorAll('[data-cw-step]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cw = await NexusDB.get('customWidgets', btn.dataset.cwStep);
        if (!cw) return;
        const nextVal = Math.max(0, Number(cw.current || 0) + Number(btn.dataset.delta));
        await NexusDB.update('customWidgets', { ...cw, current: nextVal });
        app.rerenderCurrent();
      });
    });
    container.querySelectorAll('[data-cw-edit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cw = await NexusDB.get('customWidgets', btn.dataset.cwEdit);
        if (cw) openCustomWidgetModal(cw);
      });
    });
    container.querySelectorAll('[data-cw-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await NexusDB.remove('customWidgets', btn.dataset.cwDel);
        app.toast('Özel widget silindi.', 'info');
        app.rerenderCurrent();
      });
    });

    // Finance mini chart (6 months)
    if (!hidden.has('finance')) {
      const canvas = document.getElementById('dashFinanceChart');
      if (canvas) {
        const labels = [];
        const incData = [];
        const expData = [];
        for (let i = 5; i >= 0; i--) {
          const ym = NexusDateUtil.isoMonthOffset(-i, 1).slice(0, 7);
          const [, m] = ym.split('-').map(Number);
          labels.push(app.TR_MONTHS_SHORT[m - 1]);
          const rows = transactions.filter((t) => app.getMonthKey(t.date) === ym);
          incData.push(rows.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0));
          expData.push(rows.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0));
        }
        app.createChart('dashFinance', canvas, {
          type: 'bar',
          data: {
            labels,
            datasets: [
              { label: 'Gelir', data: incData, backgroundColor: 'rgba(16, 185, 129, 0.72)', borderRadius: 6, maxBarThickness: 22 },
              { label: 'Gider', data: expData, backgroundColor: 'rgba(244, 63, 94, 0.68)', borderRadius: 6, maxBarThickness: 22 }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { labels: { color: '#94a3b8', boxWidth: 10, font: { size: 11 } } }
            },
            scales: {
              x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 11 } } },
              y: { grid: { color: 'rgba(148,163,184,0.08)' }, ticks: { color: '#64748b', font: { size: 10 } } }
            }
          }
        });
      }
    }
  }

  async function loadWeatherUI(force = false) {
    const w = await global.NexusApp.fetchWeather(force);
    const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setText('wCity', w.city);
    setText('wTemp', `${w.temp}°`);
    setText('wDesc', w.label);
    setText('wFeels', `${w.feelsLike}°`);
    setText('wHum', `${w.humidity}%`);
    setText('wWind', `${w.wind} km/s`);
    const iconEl = document.getElementById('wIcon');
    if (iconEl) {
      iconEl.innerHTML = `<i data-lucide="${global.NexusApp.esc(w.icon || 'cloud-sun')}"></i>`;
      global.NexusApp.refreshIcons(iconEl);
    }
    if (force) global.NexusApp.toast('Hava durumu güncellendi.', 'success');
  }

  function moveWidget(id, dir) {
    const order = SettingsStore.get('widgetOrder').slice();
    const idx = order.indexOf(id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= order.length) return;
    [order[idx], order[targetIdx]] = [order[targetIdx], order[idx]];
    SettingsStore.set({ widgetOrder: order });
  }

  function openWidgetManagerModal() {
    const app = global.NexusApp;
    const renderList = () => {
      const order = SettingsStore.get('widgetOrder');
      const hidden = new Set(SettingsStore.get('hiddenWidgets'));
      return `
        <div class="list-stack" id="wmList">
          ${order.map((id, idx) => {
            const meta = WIDGET_LABELS[id];
            const isHidden = hidden.has(id);
            return `
              <div class="list-item" style="opacity:${isHidden ? 0.55 : 1};">
                <i data-lucide="${meta.icon}" class="text-cyan" style="width:17px;height:17px;"></i>
                <div class="item-body"><div class="item-title">${app.esc(meta.label)}</div></div>
                <div class="item-actions">
                  <button class="icon-btn sm" type="button" data-wm-move="${id}" data-dir="-1" ${idx === 0 ? 'disabled' : ''}><i data-lucide="arrow-up"></i></button>
                  <button class="icon-btn sm" type="button" data-wm-move="${id}" data-dir="1" ${idx === order.length - 1 ? 'disabled' : ''}><i data-lucide="arrow-down"></i></button>
                  <button class="btn btn-sm ${isHidden ? '' : 'btn-success'}" type="button" data-wm-toggle="${id}">
                    <i data-lucide="${isHidden ? 'eye-off' : 'eye'}"></i>
                    ${isHidden ? 'Gizli' : 'Görünür'}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    };

    const bind = (modalEl) => {
      modalEl.querySelectorAll('[data-wm-move]').forEach((btn) => {
        btn.onclick = () => {
          moveWidget(btn.dataset.wmMove, Number(btn.dataset.dir));
          modalEl.querySelector('.modal-body').innerHTML = renderList();
          app.refreshIcons(modalEl);
          bind(modalEl);
        };
      });
      modalEl.querySelectorAll('[data-wm-toggle]').forEach((btn) => {
        btn.onclick = () => {
          const id = btn.dataset.wmToggle;
          const hidden = new Set(SettingsStore.get('hiddenWidgets'));
          if (hidden.has(id)) hidden.delete(id); else hidden.add(id);
          SettingsStore.set({ hiddenWidgets: Array.from(hidden) });
          modalEl.querySelector('.modal-body').innerHTML = renderList();
          app.refreshIcons(modalEl);
          bind(modalEl);
        };
      });
    };

    app.openModal({
      title: 'Dashboard Widget Ayarları',
      bodyHtml: renderList(),
      footerHtml: `
        <button class="btn" type="button" id="wmResetBtn">Varsayılana Sıfırla</button>
        <button class="btn btn-primary" type="button" id="wmSaveClose">Uygula &amp; Kapat</button>
      `,
      onOpen: (el) => {
        bind(el);
        el.querySelector('#wmResetBtn').onclick = () => {
          SettingsStore.resetWidgets();
          el.querySelector('.modal-body').innerHTML = renderList();
          app.refreshIcons(el);
          bind(el);
          app.toast('Widget düzeni sıfırlandı.', 'info');
        };
        el.querySelector('#wmSaveClose').onclick = () => {
          app.closeModal();
          app.navigate('dashboard', { updateHash: false });
        };
      }
    });
  }

  function openReminderModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Hatırlatmayı Düzenle' : 'Yeni Hatırlatma',
      bodyHtml: `
        <form id="remForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Başlık *</label>
            <input class="input" name="title" value="${app.esc(existing?.title || '')}" placeholder="Örn: Fatura son ödeme günü" required />
          </div>
          <div class="form-group">
            <label class="form-label">Tarih</label>
            <input class="input" type="date" name="date" value="${app.esc(existing?.date || NexusDateUtil.isoDateOffset(0))}" />
          </div>
          <div class="form-group">
            <label class="form-label">Saat</label>
            <input class="input" type="time" name="time" value="${app.esc(existing?.time || '09:00')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Kategori</label>
            <select class="select" name="category">
              ${['Genel', 'Finans', 'Ev', 'Araç', 'Sağlık', 'İş'].map((c) => `<option ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Öncelik</label>
            <select class="select" name="priority">
              <option value="high" ${existing?.priority === 'high' ? 'selected' : ''}>Yüksek</option>
              <option value="medium" ${!existing || existing?.priority === 'medium' ? 'selected' : ''}>Orta</option>
              <option value="low" ${existing?.priority === 'low' ? 'selected' : ''}>Düşük</option>
            </select>
          </div>
        </form>
      `,
      footerHtml: `
        <button class="btn" type="button" data-modal-close>Vazgeç</button>
        <button class="btn btn-primary" type="submit" form="remForm">${isEdit ? 'Güncelle' : 'Kaydet'}</button>
      `,
      onOpen: (el) => {
        el.querySelector('#remForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            title: fd.get('title').toString().trim(),
            date: fd.get('date').toString(),
            time: fd.get('time').toString(),
            category: fd.get('category').toString(),
            priority: fd.get('priority').toString(),
            done: existing ? Boolean(existing.done) : false
          };
          if (!payload.title) return;
          if (isEdit) await NexusDB.update('reminders', { ...existing, ...payload });
          else await NexusDB.add('reminders', payload);
          app.closeModal();
          app.toast(isEdit ? 'Hatırlatma güncellendi.' : 'Hatırlatma eklendi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  function openCustomWidgetModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Özel Widget Düzenle' : 'Yeni Özel Widget Ekle',
      bodyHtml: `
        <form id="cwForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Widget Başlığı *</label>
            <input class="input" name="title" value="${app.esc(existing?.title || '')}" placeholder="Örn: Su Takibi, Sınav Geri Sayım" required />
          </div>
          <div class="form-group">
            <label class="form-label">Tip</label>
            <select class="select" name="type" id="cwTypeSel">
              <option value="counter" ${existing?.type === 'counter' ? 'selected' : ''}>Sayaç (+ / -)</option>
              <option value="countdown" ${existing?.type === 'countdown' ? 'selected' : ''}>Geri Sayım (Tarih)</option>
              <option value="text" ${existing?.type === 'text' ? 'selected' : ''}>Bilgi / Hedef Kartı</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Renk</label>
            <input class="input" type="color" name="color" value="${app.esc(existing?.color || '#06b6d4')}" style="height:42px;padding:4px;" />
          </div>
          <div class="form-group">
            <label class="form-label">Hedef Tarih (Geri Sayım için)</label>
            <input class="input" type="date" name="targetDate" value="${app.esc(existing?.targetDate || NexusDateUtil.isoDateOffset(30))}" />
          </div>
          <div class="form-group">
            <label class="form-label">Birim (Sayaç için)</label>
            <input class="input" name="unit" value="${app.esc(existing?.unit || 'Adet')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Mevcut Değer</label>
            <input class="input" type="number" name="current" value="${app.esc(existing?.current ?? 0)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Hedef Değer</label>
            <input class="input" type="number" name="target" value="${app.esc(existing?.target ?? 10)}" />
          </div>
          <div class="form-group full">
            <label class="form-label">Açıklama / Metin</label>
            <textarea class="textarea" name="value" style="min-height:66px;">${app.esc(existing?.value || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="cwForm">${isEdit ? 'Güncelle' : 'Ekle'}</button>`,
      onOpen: (el) => {
        el.querySelector('#cwForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            title: fd.get('title').toString().trim(),
            type: fd.get('type').toString(),
            color: fd.get('color').toString(),
            targetDate: fd.get('targetDate').toString(),
            unit: fd.get('unit').toString().trim(),
            current: Number(fd.get('current') || 0),
            target: Number(fd.get('target') || 0),
            value: fd.get('value').toString().trim()
          };
          if (!payload.title) return;
          if (isEdit) await NexusDB.update('customWidgets', { ...existing, ...payload });
          else await NexusDB.add('customWidgets', payload);
          app.closeModal();
          app.toast(isEdit ? 'Widget güncellendi.' : 'Özel widget eklendi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  global.DashboardModule = { render, openReminderModal, openWidgetManagerModal, openCustomWidgetModal };
})(window);
