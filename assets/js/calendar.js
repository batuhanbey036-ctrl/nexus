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
          <button class="btn btn-sm" type="button" id="calMailSyncBtn"><i data-lucide="mail"></i>Mailden Ekle</button>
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
    document.getElementById('calMailSyncBtn')?.addEventListener('click', openMailImportModal);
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

  /* ---------------- Mail / ICS -> Takvim Ayrıştırıcı ---------------- */
  function extractEventsFromMailText(rawText, subjectHint = '') {
    const app = global.NexusApp;
    const text = String(rawText || '');
    const results = [];

    // 1) .ics formatı algılama (BEGIN:VEVENT)
    if (text.includes('BEGIN:VEVENT')) {
      const blocks = text.split('BEGIN:VEVENT').slice(1);
      for (const blk of blocks) {
        const endIdx = blk.indexOf('END:VEVENT');
        const body = endIdx >= 0 ? blk.slice(0, endIdx) : blk;
        const summary = (body.match(/SUMMARY[^:]*:(.*)/i)?.[1] || subjectHint || 'Takvim Daveti').trim();
        const dtStart = (body.match(/DTSTART[^:]*:(\d{8})(?:T(\d{4}))?/i));
        const location = (body.match(/LOCATION[^:]*:(.*)/i)?.[1] || '').trim();
        if (dtStart) {
          const y = dtStart[1].slice(0, 4);
          const m = dtStart[1].slice(4, 6);
          const d = dtStart[1].slice(6, 8);
          const hh = dtStart[2] ? dtStart[2].slice(0, 2) : '10';
          const mm = dtStart[2] ? dtStart[2].slice(2, 4) : '00';
          results.push({ title: summary, date: `${y}-${m}-${d}`, startTime: `${hh}:${mm}`, location, category: 'Mail' });
        }
      }
      if (results.length) return results;
    }

    // 2) Doğal dil mail metninden tarih & saat çıkarımı (TR + EN)
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const monthsMap = {
      ocak: 1, şubat: 2, mart: 3, nisan: 4, mayıs: 5, haziran: 6,
      temmuz: 7, ağustos: 8, eylül: 9, ekim: 10, kasım: 11, aralık: 12,
      jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
    };

    const nowYear = new Date().getFullYear();
    const subject = subjectHint || (text.match(/^(?:Subject|Konu)\s*:\s*(.+)$/im)?.[1] || '').trim();

    for (const line of lines) {
      let isoDate = null;
      const isoM = line.match(/(\d{4})-(\d{2})-(\d{2})/);
      const trNumM = line.match(/(\d{1,2})[./](\d{1,2})[./](\d{4})/);
      const trWordM = line.match(/(\d{1,2})\s+(ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:\s+(\d{4}))?/i);

      if (isoM) {
        isoDate = `${isoM[1]}-${isoM[2]}-${isoM[3]}`;
      } else if (trNumM) {
        isoDate = `${trNumM[3]}-${trNumM[2].padStart(2, '0')}-${trNumM[1].padStart(2, '0')}`;
      } else if (trWordM) {
        const mon = monthsMap[trWordM[2].toLocaleLowerCase('tr')] || 1;
        const yr = trWordM[3] || nowYear;
        isoDate = `${yr}-${String(mon).padStart(2, '0')}-${trWordM[1].padStart(2, '0')}`;
      } else if (/\byarın\b/i.test(line)) {
        isoDate = NexusDateUtil.isoDateOffset(1);
      }

      if (isoDate) {
        const tm = line.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
        const startTime = tm ? `${tm[1].padStart(2, '0')}:${tm[2]}` : '10:00';
        const title = subject || (line.length > 56 ? line.slice(0, 56) + '...' : line);
        const locM = text.match(/(?:Konum|Yer|Location|Adres)\s*:\s*(.+)/i);
        results.push({
          title,
          date: isoDate,
          startTime,
          location: locM ? locM[1].trim() : '',
          category: 'Mail',
          description: line
        });
      }
    }

    // Tekilleştir
    const seen = new Set();
    return results.filter((r) => {
      const k = `${r.date}|${r.startTime}|${r.title}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  async function fetchGmailMessages(accessToken) {
    const listRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10&q=meeting+OR+toplant%C4%B1+OR+randevu+OR+fatura+OR+u%C3%A7u%C5%9F+OR+davet', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!listRes.ok) throw new Error(`Gmail API Hatası (${listRes.status})`);
    const listData = await listRes.json();
    const msgs = listData.messages || [];
    const parsedEvents = [];

    for (const m of msgs.slice(0, 6)) {
      const detailRes = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=full`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!detailRes.ok) continue;
      const detail = await detailRes.json();
      const headers = detail.payload?.headers || [];
      const subject = headers.find((h) => h.name === 'Subject')?.value || 'Gmail Etkinliği';
      const snippet = detail.snippet || '';
      const found = extractEventsFromMailText(`${subject}\n${snippet}`, subject);
      found.forEach((ev) => parsedEvents.push(ev));
    }
    return parsedEvents;
  }

  function openMailImportModal() {
    const app = global.NexusApp;
    const savedClientId = SettingsStore.get('gmailClientId') || '';

    app.openModal({
      title: 'Mail / Takvim Daveti İçe Aktar',
      size: 'lg',
      bodyHtml: `
        <div class="mb-3" style="padding:12px 14px;border-radius:12px;background:rgba(6,182,212,0.09);border:1px solid var(--border-accent);font-size:12.5px;">
          <strong>Nasıl çalışır?</strong> Telefon veya bilgisayardaki mail uygulamanızdan aldığınız metni / <code>.eml</code> / <code>.ics</code> dosyasını yükleyip tek tıkla takvime dönüştürebilir veya Gmail Access Token / Client ID ile doğrudan Gmail gelen kutunuzu tarayabilirsiniz.
        </div>

        <div class="tab-bar mb-3">
          <button class="tab-btn active" type="button" id="mTabPaste">Metin / .EML / .ICS</button>
          <button class="tab-btn" type="button" id="mTabGmail">Gmail API Bağlantısı</button>
        </div>

        <div id="mPanePaste">
          <div class="form-group mb-3">
            <label class="form-label">Dosya Yükle (.ics veya .eml)</label>
            <input class="input" type="file" id="mailFileInput" accept=".ics,.eml,.txt" />
          </div>
          <div class="form-group mb-3">
            <label class="form-label">veya Mail Metnini Yapıştırın</label>
            <textarea class="textarea" id="mailTextArea" placeholder="Örn: Konu: Diş Hekimi Randevusu&#10;Tarih: 28 Aralık 2026 saat 14:30&#10;Konum: Nişantaşı Klinik"></textarea>
          </div>
          <button class="btn btn-primary btn-sm" type="button" id="parseMailBtn"><i data-lucide="sparkles"></i>Tarihleri Tara</button>
        </div>

        <div id="mPaneGmail" class="hidden">
          <div class="form-grid mb-3">
            <div class="form-group full">
              <label class="form-label">Google OAuth Client ID (Opsiyonel kayıt)</label>
              <input class="input mono" id="gmailClientIdInput" value="${app.esc(savedClientId)}" placeholder="xxxx.apps.googleusercontent.com" />
            </div>
            <div class="form-group full">
              <label class="form-label">Gmail OAuth Access Token (gmail.readonly)</label>
              <input class="input mono" id="gmailTokenInput" placeholder="ya29.a0..." />
              <small class="text-muted">Google OAuth Playground'dan veya kendi uygulamanızdan aldığınız geçici token ile mailleri doğrudan çekebilirsiniz.</small>
            </div>
          </div>
          <button class="btn btn-primary btn-sm" type="button" id="fetchGmailBtn"><i data-lucide="mail-search"></i>Mailleri Çek ve Tara</button>
        </div>

        <div id="mailParsedList" class="mt-4"></div>
      `,
      onOpen: (el) => {
        const pPaste = el.querySelector('#mPanePaste');
        const pGmail = el.querySelector('#mPaneGmail');
        const tPaste = el.querySelector('#mTabPaste');
        const tGmail = el.querySelector('#mTabGmail');
        const outEl = el.querySelector('#mailParsedList');

        tPaste.onclick = () => {
          tPaste.classList.add('active'); tGmail.classList.remove('active');
          pPaste.classList.remove('hidden'); pGmail.classList.add('hidden');
        };
        tGmail.onclick = () => {
          tGmail.classList.add('active'); tPaste.classList.remove('active');
          pGmail.classList.remove('hidden'); pPaste.classList.add('hidden');
        };

        const renderFound = (items) => {
          if (!items.length) {
            outEl.innerHTML = '<div class="empty-state" style="padding:16px;"><p>Metinde geçerli bir tarih/etkinlik bulunamadı.</p></div>';
            return;
          }
          outEl.innerHTML = `
            <div class="flex items-center justify-between mb-2">
              <strong>Bulunan Etkinlikler (${items.length})</strong>
              <button class="btn btn-success btn-sm" type="button" id="addAllMailEvBtn"><i data-lucide="calendar-plus"></i>Hepsini Takvime Ekle</button>
            </div>
            <div class="list-stack">
              ${items.map((it, idx) => `
                <div class="list-item">
                  <div class="item-body">
                    <div class="item-title">${app.esc(it.title)}</div>
                    <div class="item-meta">${app.formatDateTR(it.date)} • ${app.esc(it.startTime)} ${it.location ? `• ${app.esc(it.location)}` : ''}</div>
                  </div>
                  <button class="btn btn-primary btn-sm" type="button" data-add-mail-idx="${idx}">Ekle</button>
                </div>
              `).join('')}
            </div>
          `;
          app.refreshIcons(outEl);

          const saveOne = async (it) => {
            await NexusDB.add('events', {
              title: it.title,
              date: it.date,
              startTime: it.startTime || '10:00',
              endTime: '',
              category: it.category || 'Mail',
              color: '#3b82f6',
              location: it.location || '',
              description: it.description || 'Mail üzerinden içe aktarıldı'
            });
          };

          outEl.querySelectorAll('[data-add-mail-idx]').forEach((b) => {
            b.onclick = async () => {
              await saveOne(items[Number(b.dataset.addMailIdx)]);
              b.disabled = true;
              b.textContent = 'Eklendi ✓';
              app.toast('Etkinlik takvime eklendi.', 'success');
              app.rerenderCurrent();
            };
          });

          outEl.querySelector('#addAllMailEvBtn').onclick = async () => {
            for (const it of items) await saveOne(it);
            app.closeModal();
            app.toast(`${items.length} etkinlik takvime eklendi.`, 'success');
            app.rerenderCurrent();
          };
        };

        el.querySelector('#mailFileInput').addEventListener('change', async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const txt = await f.text();
          el.querySelector('#mailTextArea').value = txt;
          renderFound(extractEventsFromMailText(txt));
        });

        el.querySelector('#parseMailBtn').onclick = () => {
          const txt = el.querySelector('#mailTextArea').value;
          renderFound(extractEventsFromMailText(txt));
        };

        el.querySelector('#fetchGmailBtn').onclick = async () => {
          const cid = el.querySelector('#gmailClientIdInput').value.trim();
          const token = el.querySelector('#gmailTokenInput').value.trim();
          if (cid) SettingsStore.set({ gmailClientId: cid });
          if (!token) {
            app.toast('Lütfen Gmail Access Token girin.', 'warning');
            return;
          }
          try {
            outEl.innerHTML = '<p class="text-muted">Gmail taranıyor...</p>';
            const items = await fetchGmailMessages(token);
            renderFound(items);
          } catch (err) {
            outEl.innerHTML = `<p class="text-rose">${app.esc(err.message)}</p>`;
          }
        };
      }
    });
  }

  global.CalendarModule = { render, openEventModal, openMailImportModal };
})(window);
