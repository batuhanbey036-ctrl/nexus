/**
 * NEXUS – Calendar Module (calendar.js)
 * Günlük, haftalık ve aylık etkileşimli takvim.
 */
(function (global) {
  'use strict';

  let viewMode = 'month';
  let cursorDate = new Date();
  const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

  function toISO(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  async function render(container) {
    const app = global.NexusApp;
    const todayIso = NexusDateUtil.isoDateOffset(0);
    const [events, tasks, vehicles] = await Promise.all([
      NexusDB.list('events'),
      NexusDB.list('tasks'),
      NexusDB.list('vehicles')
    ]);

    // Takvimde gösterilecek birleşik kayıtlar
    const itemsByDate = {};
    const pushItem = (date, obj) => {
      if (!date) return;
      if (!itemsByDate[date]) itemsByDate[date] = [];
      itemsByDate[date].push(obj);
    };

    events.forEach((e) => pushItem(e.date, { kind: 'event', id: e.id, title: e.title, time: e.startTime || '', color: e.color || '#06b6d4', raw: e }));
    tasks.forEach((t) => {
      if (t.dueDate && !t.completed) {
        pushItem(t.dueDate, { kind: 'task', id: t.id, title: `✓ ${t.title}`, time: t.dueTime || '', color: '#f59e0b', raw: t });
      }
    });
    vehicles.forEach((v) => {
      if (v.inspectionEnd) pushItem(v.inspectionEnd, { kind: 'alert', title: `${v.plate} Muayene`, time: '', color: '#f43f5e' });
      if (v.insuranceEnd) pushItem(v.insuranceEnd, { kind: 'alert', title: `${v.plate} Sigorta`, time: '', color: '#f43f5e' });
      if (v.kaskoEnd) pushItem(v.kaskoEnd, { kind: 'alert', title: `${v.plate} Kasko`, time: '', color: '#ec4899' });
    });

    Object.values(itemsByDate).forEach((arr) => arr.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99')));

    let periodTitle = '';
    if (viewMode === 'month') periodTitle = `${app.TR_MONTHS[cursorDate.getMonth()]} ${cursorDate.getFullYear()}`;
    else if (viewMode === 'week') {
      const start = getMonday(cursorDate);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      periodTitle = `${start.getDate()} ${app.TR_MONTHS_SHORT[start.getMonth()]} – ${end.getDate()} ${app.TR_MONTHS_SHORT[end.getMonth()]} ${end.getFullYear()}`;
    } else {
      periodTitle = `${cursorDate.getDate()} ${app.TR_MONTHS[cursorDate.getMonth()]} ${cursorDate.getFullYear()}, ${app.TR_DAYS[cursorDate.getDay()]}`;
    }

    container.innerHTML = `
      <div class="module-toolbar">
        <div class="flex items-center gap-2 flex-wrap">
          <button class="icon-btn sm" type="button" id="calPrevBtn" title="Önceki"><i data-lucide="chevron-left"></i></button>
          <button class="btn btn-sm" type="button" id="calTodayBtn">Bugün</button>
          <button class="icon-btn sm" type="button" id="calNextBtn" title="Sonraki"><i data-lucide="chevron-right"></i></button>
          <strong style="font-size:16px;margin-left:6px;">${app.esc(periodTitle)}</strong>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <div class="tab-bar">
            <button class="tab-btn ${viewMode === 'day' ? 'active' : ''}" data-cview="day">Gün</button>
            <button class="tab-btn ${viewMode === 'week' ? 'active' : ''}" data-cview="week">Hafta</button>
            <button class="tab-btn ${viewMode === 'month' ? 'active' : ''}" data-cview="month">Ay</button>
          </div>
          <button class="btn btn-primary btn-sm" type="button" id="calAddEventBtn"><i data-lucide="plus"></i>Etkinlik</button>
        </div>
      </div>

      <div class="card" id="calBody"></div>
    `;

    container.querySelectorAll('[data-cview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        viewMode = btn.dataset.cview;
        app.rerenderCurrent();
      });
    });

    document.getElementById('calTodayBtn')?.addEventListener('click', () => {
      cursorDate = new Date();
      app.rerenderCurrent();
    });
    document.getElementById('calPrevBtn')?.addEventListener('click', () => shiftCursor(-1));
    document.getElementById('calNextBtn')?.addEventListener('click', () => shiftCursor(1));
    document.getElementById('calAddEventBtn')?.addEventListener('click', () => openEventModal(null, toISO(cursorDate)));

    const body = document.getElementById('calBody');
    if (viewMode === 'month') renderMonth(body, itemsByDate, todayIso);
    else if (viewMode === 'week') renderWeek(body, itemsByDate, todayIso);
    else renderDay(body, itemsByDate, todayIso);
  }

  function shiftCursor(dir) {
    if (viewMode === 'month') cursorDate.setMonth(cursorDate.getMonth() + dir);
    else if (viewMode === 'week') cursorDate.setDate(cursorDate.getDate() + dir * 7);
    else cursorDate.setDate(cursorDate.getDate() + dir);
    global.NexusApp.rerenderCurrent();
  }

  function getMonday(d) {
    const copy = new Date(d);
    const day = copy.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    copy.setDate(copy.getDate() + diff);
    copy.setHours(12, 0, 0, 0);
    return copy;
  }

  function renderMonth(body, itemsByDate, todayIso) {
    const app = global.NexusApp;
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const first = new Date(year, month, 1, 12, 0, 0);
    const startOffset = (first.getDay() + 6) % 7; // Pzt=0
    const startDate = new Date(year, month, 1 - startOffset, 12, 0, 0);

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      const iso = toISO(d);
      const list = itemsByDate[iso] || [];
      cells.push(`
        <div class="cal-cell ${d.getMonth() !== month ? 'other-month' : ''} ${iso === todayIso ? 'today' : ''}" data-cal-day="${iso}">
          <span class="cal-day-num">${d.getDate()}</span>
          ${list.slice(0, 3).map((it) => `
            <div class="cal-pill" style="border-left-color:${app.esc(it.color)};background:${app.esc(it.color)}24;" title="${app.esc(it.title)}">
              ${it.time ? `${app.esc(it.time)} ` : ''}${app.esc(it.title)}
            </div>
          `).join('')}
          ${list.length > 3 ? `<small class="text-muted" style="font-size:10px;">+${list.length - 3} daha</small>` : ''}
        </div>
      `);
    }

    body.innerHTML = `
      <div class="cal-grid mb-2">
        ${WEEKDAYS.map((w) => `<div class="cal-weekday">${w}</div>`).join('')}
      </div>
      <div class="cal-grid">${cells.join('')}</div>
    `;

    body.querySelectorAll('[data-cal-day]').forEach((cell) => {
      cell.addEventListener('click', () => openDayAgendaModal(cell.dataset.calDay, itemsByDate[cell.dataset.calDay] || []));
    });
  }

  function renderWeek(body, itemsByDate, todayIso) {
    const app = global.NexusApp;
    const monday = getMonday(cursorDate);
    const cols = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const iso = toISO(d);
      const list = itemsByDate[iso] || [];
      cols.push(`
        <div class="week-col ${iso === todayIso ? 'today' : ''}">
          <div class="flex items-center justify-between mb-2">
            <div>
              <div class="text-muted" style="font-size:11px;font-weight:700;">${WEEKDAYS[i]}</div>
              <div style="font-size:18px;font-weight:700;">${d.getDate()} ${app.TR_MONTHS_SHORT[d.getMonth()]}</div>
            </div>
            <button class="icon-btn sm" type="button" data-add-day="${iso}" title="Etkinlik ekle"><i data-lucide="plus"></i></button>
          </div>
          <div class="list-stack">
            ${list.length ? list.map((it) => `
              <div class="cal-pill" style="padding:8px 9px;white-space:normal;cursor:${it.kind === 'event' ? 'pointer' : 'default'};border-left-color:${app.esc(it.color)};background:${app.esc(it.color)}24;" ${it.kind === 'event' ? `data-edit-ev="${app.esc(it.id)}"` : ''}>
                ${it.time ? `<div style="font-size:10px;opacity:0.8;">${app.esc(it.time)}</div>` : ''}
                <div>${app.esc(it.title)}</div>
              </div>
            `).join('') : '<small class="text-muted">Plan yok</small>'}
          </div>
        </div>
      `);
    }
    body.innerHTML = `<div class="week-grid">${cols.join('')}</div>`;
    body.querySelectorAll('[data-add-day]').forEach((b) => {
      b.addEventListener('click', () => openEventModal(null, b.dataset.addDay));
    });
    body.querySelectorAll('[data-edit-ev]').forEach((p) => {
      p.addEventListener('click', async () => {
        const ev = await NexusDB.get('events', p.dataset.editEv);
        if (ev) openEventModal(ev);
      });
    });
  }

  function renderDay(body, itemsByDate) {
    const app = global.NexusApp;
    const iso = toISO(cursorDate);
    const list = itemsByDate[iso] || [];
    body.innerHTML = `
      <div class="flex items-center justify-between mb-4">
        <h3 class="card-title"><i data-lucide="calendar"></i>Günün Ajandası (${list.length})</h3>
        <button class="btn btn-primary btn-sm" type="button" id="dayAddBtn"><i data-lucide="plus"></i>Bu Güne Ekle</button>
      </div>
      <div class="list-stack">
        ${list.length ? list.map((it) => `
          <div class="list-item">
            <span class="color-dot" style="background:${app.esc(it.color)};"></span>
            <div class="item-body">
              <div class="item-title">${app.esc(it.title)}</div>
              <div class="item-meta">
                <span>${it.time ? app.esc(it.time) : 'Tüm gün'}</span>
                ${it.raw?.location ? `<span>• ${app.esc(it.raw.location)}</span>` : ''}
                ${it.raw?.description ? `<span>• ${app.esc(it.raw.description)}</span>` : ''}
              </div>
            </div>
            <span class="badge">${it.kind === 'event' ? 'Etkinlik' : it.kind === 'task' ? 'Görev' : 'Uyarı'}</span>
            ${it.kind === 'event' ? `
              <button class="icon-btn sm" type="button" data-edit-ev="${app.esc(it.id)}"><i data-lucide="pencil"></i></button>
              <button class="icon-btn sm" type="button" data-del-ev="${app.esc(it.id)}"><i data-lucide="trash-2"></i></button>
            ` : ''}
          </div>
        `).join('') : '<div class="empty-state"><i data-lucide="sun"></i><p>Bu gün için kayıtlı etkinlik veya görev yok.</p></div>'}
      </div>
    `;
    document.getElementById('dayAddBtn')?.addEventListener('click', () => openEventModal(null, iso));
    body.querySelectorAll('[data-edit-ev]').forEach((b) => {
      b.addEventListener('click', async () => {
        const ev = await NexusDB.get('events', b.dataset.editEv);
        if (ev) openEventModal(ev);
      });
    });
    body.querySelectorAll('[data-del-ev]').forEach((b) => {
      b.addEventListener('click', async () => {
        await NexusDB.remove('events', b.dataset.delEv);
        app.toast('Etkinlik silindi.', 'info');
        app.rerenderCurrent();
      });
    });
  }

  function openDayAgendaModal(iso, list) {
    const app = global.NexusApp;
    app.openModal({
      title: `${app.formatDateTR(iso)}`,
      bodyHtml: `
        <div class="list-stack">
          ${list.length ? list.map((it) => `
            <div class="list-item">
              <span class="color-dot" style="background:${app.esc(it.color)};"></span>
              <div class="item-body">
                <div class="item-title">${app.esc(it.title)}</div>
                <div class="item-meta">${it.time || 'Tüm gün'} ${it.raw?.location ? `• ${app.esc(it.raw.location)}` : ''}</div>
              </div>
              ${it.kind === 'event' ? `
                <button class="icon-btn sm" type="button" data-ev-edit="${app.esc(it.id)}"><i data-lucide="pencil"></i></button>
                <button class="icon-btn sm" type="button" data-ev-del="${app.esc(it.id)}"><i data-lucide="trash-2"></i></button>
              ` : ''}
            </div>
          `).join('') : '<p class="text-muted" style="text-align:center;">Bu tarihte etkinlik yok.</p>'}
        </div>
      `,
      footerHtml: `
        <button class="btn" type="button" data-modal-close>Kapat</button>
        <button class="btn btn-primary" type="button" id="agendaAddEv"><i data-lucide="plus"></i>Etkinlik Ekle</button>
      `,
      onOpen: (el) => {
        el.querySelector('#agendaAddEv').onclick = () => openEventModal(null, iso);
        el.querySelectorAll('[data-ev-edit]').forEach((b) => {
          b.onclick = async () => {
            const ev = await NexusDB.get('events', b.dataset.evEdit);
            if (ev) openEventModal(ev);
          };
        });
        el.querySelectorAll('[data-ev-del]').forEach((b) => {
          b.onclick = async () => {
            await NexusDB.remove('events', b.dataset.evDel);
            app.closeModal();
            app.toast('Etkinlik silindi.', 'info');
            app.rerenderCurrent();
          };
        });
      }
    });
  }

  function openEventModal(existing = null, defaultDate = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Etkinliği Düzenle' : 'Yeni Takvim Etkinliği',
      bodyHtml: `
        <form id="evForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Başlık *</label>
            <input class="input" name="title" value="${app.esc(existing?.title || '')}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Tarih</label>
            <input class="input" type="date" name="date" value="${app.esc(existing?.date || defaultDate || NexusDateUtil.isoDateOffset(0))}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Renk</label>
            <input class="input" type="color" name="color" value="${app.esc(existing?.color || '#06b6d4')}" style="height:42px;padding:4px;" />
          </div>
          <div class="form-group">
            <label class="form-label">Başlangıç Saati</label>
            <input class="input" type="time" name="startTime" value="${app.esc(existing?.startTime || '10:00')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Bitiş Saati</label>
            <input class="input" type="time" name="endTime" value="${app.esc(existing?.endTime || '11:00')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Kategori</label>
            <select class="select" name="category">
              ${['İş', 'Kişisel', 'Sosyal', 'Aile', 'Araç', 'Ev', 'Eğitim', 'Sağlık'].map((c) => `<option ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Konum</label>
            <input class="input" name="location" value="${app.esc(existing?.location || '')}" placeholder="Örn: Google Meet / Moda" />
          </div>
          <div class="form-group full">
            <label class="form-label">Açıklama</label>
            <textarea class="textarea" name="description" style="min-height:68px;">${app.esc(existing?.description || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `
        ${isEdit ? '<button class="btn btn-danger" type="button" id="evDeleteBtn" style="margin-right:auto;">Sil</button>' : ''}
        <button class="btn" type="button" data-modal-close>Vazgeç</button>
        <button class="btn btn-primary" type="submit" form="evForm">${isEdit ? 'Güncelle' : 'Kaydet'}</button>
      `,
      onOpen: (el) => {
        el.querySelector('#evDeleteBtn')?.addEventListener('click', async () => {
          await NexusDB.remove('events', existing.id);
          app.closeModal();
          app.toast('Etkinlik silindi.', 'info');
          app.rerenderCurrent();
        });
        el.querySelector('#evForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            title: fd.get('title').toString().trim(),
            date: fd.get('date').toString(),
            startTime: fd.get('startTime').toString(),
            endTime: fd.get('endTime').toString(),
            category: fd.get('category').toString(),
            color: fd.get('color').toString(),
            location: fd.get('location').toString().trim(),
            description: fd.get('description').toString().trim()
          };
          if (!payload.title) return;
          if (isEdit) await NexusDB.update('events', { ...existing, ...payload });
          else await NexusDB.add('events', payload);
          app.closeModal();
          app.toast(isEdit ? 'Etkinlik güncellendi.' : 'Etkinlik eklendi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  global.CalendarModule = { render, openEventModal };
})(window);
