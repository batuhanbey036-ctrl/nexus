/**
 * NEXUS – Vehicle Tracking Module (vehicle.js)
 * Araç bilgileri, kilometre, bakım geçmişi, lastik, muayene, sigorta ve kasko takibi.
 */
(function (global) {
  'use strict';

  let selectedVehicleId = null;

  const LOG_TYPE_META = {
    maintenance: { label: 'Bakım', cls: 'cyan' },
    fuel: { label: 'Yakıt', cls: 'amber' },
    tire: { label: 'Lastik', cls: 'blue' },
    inspection: { label: 'Muayene', cls: 'violet' },
    insurance: { label: 'Sigorta / Kasko', cls: 'emerald' },
    other: { label: 'Diğer', cls: '' }
  };

  async function render(container) {
    const app = global.NexusApp;
    const [vehicles, allLogs] = await Promise.all([
      NexusDB.list('vehicles'),
      NexusDB.list('vehicleLogs')
    ]);

    if (!vehicles.length) {
      container.innerHTML = `
        <div class="card empty-state" style="padding:56px 24px;">
          <i data-lucide="car"></i>
          <h3 style="margin:0;color:var(--text-primary);">Kayıtlı araç bulunmuyor</h3>
          <p>Kilometre, muayene, sigorta, kasko ve bakım geçmişini takip etmek için ilk aracınızı ekleyin.</p>
          <button class="btn btn-primary mt-2" type="button" id="vehEmptyAddBtn"><i data-lucide="plus"></i>Araç Ekle</button>
        </div>
      `;
      document.getElementById('vehEmptyAddBtn')?.addEventListener('click', () => openVehicleModal());
      return;
    }

    if (!selectedVehicleId || !vehicles.some((v) => v.id === selectedVehicleId)) {
      selectedVehicleId = vehicles[0].id;
    }
    const veh = vehicles.find((v) => v.id === selectedVehicleId);
    const logs = allLogs
      .filter((l) => l.vehicleId === veh.id)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const totalCost = logs.reduce((s, l) => s + Number(l.cost || 0), 0);
    const kmLeft = veh.nextServiceKm ? Number(veh.nextServiceKm) - Number(veh.currentKm || 0) : null;

    const countdownCard = (title, icon, dateStr, extra = '') => {
      const days = app.daysUntil(dateStr);
      const cls = days === null ? '' : days < 0 ? 'rose' : days <= 30 ? 'amber' : 'emerald';
      const label = days === null ? 'Belirtilmedi' : days < 0 ? `${Math.abs(days)} gün geçti!` : `${days} gün kaldı`;
      return `
        <div class="card kpi-card">
          <div class="kpi-top"><span>${title}</span><div class="kpi-icon ${cls}"><i data-lucide="${icon}"></i></div></div>
          <div class="kpi-value ${cls ? `text-${cls}` : ''}" style="font-size:21px;">${label}</div>
          <div class="kpi-foot">${dateStr ? app.formatDateTR(dateStr) : 'Tarih eklenmedi'} ${extra}</div>
        </div>
      `;
    };

    container.innerHTML = `
      <div class="module-toolbar">
        <div class="flex items-center gap-2 flex-wrap">
          ${vehicles.map((v) => `
            <button class="btn btn-sm ${v.id === veh.id ? 'btn-primary' : ''}" type="button" data-veh-sel="${app.esc(v.id)}">
              <i data-lucide="car"></i>${app.esc(v.plate)}
            </button>
          `).join('')}
        </div>
        <div class="flex gap-2 flex-wrap">
          <button class="btn btn-sm" type="button" id="vehCsvBtn"><i data-lucide="download"></i>CSV</button>
          <button class="btn btn-sm" type="button" id="addVehBtn"><i data-lucide="plus"></i>Araç Ekle</button>
          <button class="btn btn-primary btn-sm" type="button" id="addVlogBtn"><i data-lucide="wrench"></i>Kayıt Ekle</button>
        </div>
      </div>

      <div class="card vehicle-hero mb-4">
        <div>
          <div class="flex items-center gap-3 flex-wrap mb-2">
            <span class="plate-badge"><span class="tr">TR</span><span class="num">${app.esc(veh.plate)}</span></span>
            <span class="badge cyan">${app.esc(veh.fuelType || 'Benzin')}</span>
            <span class="badge">${app.esc(veh.year || '')} • ${app.esc(veh.color || '')}</span>
          </div>
          <h2 style="margin:6px 0 4px;font-size:24px;letter-spacing:-0.02em;">${app.esc(veh.make)} ${app.esc(veh.model)}</h2>
          <p class="text-muted" style="margin:0;font-size:13px;">${app.esc(veh.notes || '')}</p>
        </div>
        <div class="flex items-center gap-3 flex-wrap">
          <div style="padding:12px 18px;border-radius:14px;background:rgba(8,13,24,0.75);border:1px solid var(--border-accent);text-align:right;">
            <div class="text-muted" style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;">Güncel Kilometre</div>
            <div class="mono text-cyan" style="font-size:26px;font-weight:700;">${Number(veh.currentKm || 0).toLocaleString('tr-TR')} <span style="font-size:13px;">km</span></div>
            ${kmLeft !== null ? `<div style="font-size:11.5px;" class="${kmLeft <= 1500 ? 'text-amber' : 'text-muted'}">Sonraki bakıma ${kmLeft.toLocaleString('tr-TR')} km</div>` : ''}
          </div>
          <div class="flex flex-col gap-2" style="flex-direction:column;">
            <button class="btn btn-sm" type="button" id="quickKmBtn"><i data-lucide="gauge"></i>KM Güncelle</button>
            <div class="flex gap-2">
              <button class="icon-btn sm" type="button" id="editVehBtn" title="Aracı düzenle"><i data-lucide="pencil"></i></button>
              <button class="icon-btn sm" type="button" id="delVehBtn" title="Aracı sil"><i data-lucide="trash-2"></i></button>
            </div>
          </div>
        </div>
      </div>

      <div class="grid-4 mb-4">
        ${countdownCard('Periyodik Bakım', 'wrench', veh.nextServiceDate, veh.nextServiceKm ? `• ${Number(veh.nextServiceKm).toLocaleString('tr-TR')} km` : '')}
        ${countdownCard('Araç Muayene', 'clipboard-check', veh.inspectionEnd)}
        ${countdownCard('Trafik Sigortası', 'shield', veh.insuranceEnd)}
        ${countdownCard('Kasko Poliçesi', 'shield-check', veh.kaskoEnd)}
      </div>

      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="disc"></i>Lastik Bilgileri</h3>
            <button class="btn btn-sm" type="button" id="switchTireBtn">
              <i data-lucide="refresh-cw"></i>
              ${veh.currentTire === 'winter' ? 'Yazlığa Geç' : 'Kışlığa Geç'}
            </button>
          </div>
          <div class="list-stack">
            <div class="list-item" style="${veh.currentTire === 'winter' ? 'border-color:var(--border-accent);background:rgba(6,182,212,0.08);' : ''}">
              <i data-lucide="snowflake" class="text-cyan"></i>
              <div class="item-body">
                <div class="item-title">Kış Lastiği</div>
                <div class="item-meta">${app.esc(veh.tireWinterInfo || 'Bilgi girilmedi')}</div>
              </div>
              ${veh.currentTire === 'winter' ? '<span class="badge cyan">Takılı</span>' : ''}
            </div>
            <div class="list-item" style="${veh.currentTire === 'summer' ? 'border-color:rgba(245,158,11,0.45);background:rgba(245,158,11,0.08);' : ''}">
              <i data-lucide="sun" class="text-amber"></i>
              <div class="item-body">
                <div class="item-title">Yaz Lastiği</div>
                <div class="item-meta">${app.esc(veh.tireSummerInfo || 'Bilgi girilmedi')}</div>
              </div>
              ${veh.currentTire === 'summer' ? '<span class="badge amber">Takılı</span>' : ''}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="pie-chart"></i>Masraf Dağılımı</h3>
            <span class="badge cyan tabular">Toplam: ${app.formatMoney(totalCost)}</span>
          </div>
          <div class="chart-box sm"><canvas id="vehCostChart"></canvas></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="history"></i>Bakım &amp; Masraf Geçmişi</h3>
          <span class="badge">${logs.length} kayıt</span>
        </div>
        ${logs.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Tarih</th><th>Tür</th><th>İşlem</th><th>KM</th><th>Servis / Yer</th><th style="text-align:right;">Tutar</th><th style="text-align:right;">İşlem</th></tr>
              </thead>
              <tbody>
                ${logs.map((l) => {
                  const tm = LOG_TYPE_META[l.type] || LOG_TYPE_META.other;
                  return `
                    <tr>
                      <td class="mono">${app.formatShortDateTR(l.date)}</td>
                      <td><span class="badge ${tm.cls}">${tm.label}</span></td>
                      <td>
                        <strong>${app.esc(l.title)}</strong>
                        ${l.notes ? `<div class="text-muted" style="font-size:11.5px;">${app.esc(l.notes)}</div>` : ''}
                      </td>
                      <td class="mono">${l.km ? Number(l.km).toLocaleString('tr-TR') : '—'}</td>
                      <td class="text-muted">${app.esc(l.provider || '—')}</td>
                      <td style="text-align:right;font-weight:700;" class="tabular">${app.formatMoney(l.cost || 0)}</td>
                      <td style="text-align:right;">
                        <div class="item-actions" style="justify-content:flex-end;">
                          <button class="icon-btn sm" type="button" data-vl-edit="${app.esc(l.id)}"><i data-lucide="pencil"></i></button>
                          <button class="icon-btn sm" type="button" data-vl-del="${app.esc(l.id)}"><i data-lucide="trash-2"></i></button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="empty-state"><p>Henüz bakım veya yakıt kaydı yok.</p></div>'}
      </div>
    `;

    // Bindings
    container.querySelectorAll('[data-veh-sel]').forEach((b) => {
      b.onclick = () => { selectedVehicleId = b.dataset.vehSel; app.rerenderCurrent(); };
    });
    document.getElementById('addVehBtn')?.addEventListener('click', () => openVehicleModal());
    document.getElementById('editVehBtn')?.addEventListener('click', () => openVehicleModal(veh));
    document.getElementById('addVlogBtn')?.addEventListener('click', () => openLogModal(veh));
    document.getElementById('vehCsvBtn')?.addEventListener('click', async () => {
      const c = await NexusDB.downloadCSV('vehicleLogs', 'nexus-arac-kayitlari.csv');
      app.toast(`${c} araç kaydı CSV olarak indirildi.`, 'success');
    });

    document.getElementById('delVehBtn')?.addEventListener('click', async () => {
      const ok = await app.confirmDialog({ title: 'Aracı Sil', message: `${veh.plate} plakalı araç ve tüm kayıtları silinsin mi?`, confirmText: 'Sil' });
      if (!ok) return;
      for (const l of logs) await NexusDB.remove('vehicleLogs', l.id);
      await NexusDB.remove('vehicles', veh.id);
      selectedVehicleId = null;
      app.toast('Araç silindi.', 'info');
      app.rerenderCurrent();
    });

    document.getElementById('switchTireBtn')?.addEventListener('click', async () => {
      await NexusDB.update('vehicles', { ...veh, currentTire: veh.currentTire === 'winter' ? 'summer' : 'winter' });
      app.toast('Aktif lastik seti güncellendi.', 'success');
      app.rerenderCurrent();
    });

    document.getElementById('quickKmBtn')?.addEventListener('click', () => {
      app.openModal({
        title: `Kilometre Güncelle – ${veh.plate}`,
        bodyHtml: `
          <form id="kmForm" class="form-group">
            <label class="form-label">Yeni Kilometre</label>
            <input class="input mono" type="number" min="0" name="km" value="${veh.currentKm || 0}" required />
          </form>
        `,
        footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="kmForm">Kaydet</button>`,
        onOpen: (el) => {
          el.querySelector('#kmForm').onsubmit = async (e) => {
            e.preventDefault();
            const km = Number(new FormData(e.target).get('km'));
            await NexusDB.update('vehicles', { ...veh, currentKm: km });
            app.closeModal();
            app.toast('Kilometre güncellendi.', 'success');
            app.rerenderCurrent();
          };
        }
      });
    });

    container.querySelectorAll('[data-vl-edit]').forEach((b) => {
      b.onclick = async () => {
        const l = await NexusDB.get('vehicleLogs', b.dataset.vlEdit);
        if (l) openLogModal(veh, l);
      };
    });
    container.querySelectorAll('[data-vl-del]').forEach((b) => {
      b.onclick = async () => {
        await NexusDB.remove('vehicleLogs', b.dataset.vlDel);
        app.toast('Kayıt silindi.', 'info');
        app.rerenderCurrent();
      };
    });

    // Cost chart
    const byType = {};
    logs.forEach((l) => {
      const k = (LOG_TYPE_META[l.type] || LOG_TYPE_META.other).label;
      byType[k] = (byType[k] || 0) + Number(l.cost || 0);
    });
    const keys = Object.keys(byType);
    app.createChart('vehCost', document.getElementById('vehCostChart'), {
      type: 'doughnut',
      data: {
        labels: keys.length ? keys : ['Kayıt yok'],
        datasets: [{
          data: keys.length ? keys.map((k) => byType[k]) : [1],
          backgroundColor: keys.length ? ['#06b6d4', '#f59e0b', '#3b82f6', '#8b5cf6', '#10b981', '#f43f5e'] : ['rgba(148,163,184,0.2)'],
          borderColor: '#090e1a',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: { legend: { position: 'right', labels: { color: '#cbd5e1', boxWidth: 11 } } }
      }
    });
  }

  function openVehicleModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Araç Bilgilerini Düzenle' : 'Yeni Araç Ekle',
      size: 'lg',
      bodyHtml: `
        <form id="vehForm" class="form-grid">
          <div class="form-group"><label class="form-label">Marka *</label><input class="input" name="make" value="${app.esc(existing?.make || '')}" required /></div>
          <div class="form-group"><label class="form-label">Model *</label><input class="input" name="model" value="${app.esc(existing?.model || '')}" required /></div>
          <div class="form-group"><label class="form-label">Plaka *</label><input class="input mono" name="plate" value="${app.esc(existing?.plate || '')}" placeholder="34 ABC 123" required /></div>
          <div class="form-group"><label class="form-label">Model Yılı</label><input class="input" type="number" name="year" value="${app.esc(existing?.year || new Date().getFullYear())}" /></div>
          <div class="form-group"><label class="form-label">Yakıt Tipi</label>
            <select class="select" name="fuelType">
              ${['Benzin', 'Dizel', 'Hibrit / Benzin', 'Elektrik', 'LPG'].map((f) => `<option ${existing?.fuelType === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">Renk</label><input class="input" name="color" value="${app.esc(existing?.color || '')}" /></div>
          <div class="form-group"><label class="form-label">Güncel KM</label><input class="input" type="number" min="0" name="currentKm" value="${app.esc(existing?.currentKm ?? 0)}" /></div>
          <div class="form-group"><label class="form-label">Sonraki Bakım KM</label><input class="input" type="number" min="0" name="nextServiceKm" value="${app.esc(existing?.nextServiceKm ?? '')}" /></div>
          <div class="form-group"><label class="form-label">Sonraki Bakım Tarihi</label><input class="input" type="date" name="nextServiceDate" value="${app.esc(existing?.nextServiceDate || '')}" /></div>
          <div class="form-group"><label class="form-label">Muayene Bitiş Tarihi</label><input class="input" type="date" name="inspectionEnd" value="${app.esc(existing?.inspectionEnd || '')}" /></div>
          <div class="form-group"><label class="form-label">Trafik Sigortası Bitiş</label><input class="input" type="date" name="insuranceEnd" value="${app.esc(existing?.insuranceEnd || '')}" /></div>
          <div class="form-group"><label class="form-label">Kasko Bitiş</label><input class="input" type="date" name="kaskoEnd" value="${app.esc(existing?.kaskoEnd || '')}" /></div>
          <div class="form-group full"><label class="form-label">Yaz Lastiği Bilgisi</label><input class="input" name="tireSummerInfo" value="${app.esc(existing?.tireSummerInfo || '')}" placeholder="Marka, ebat, diş derinliği..." /></div>
          <div class="form-group full"><label class="form-label">Kış Lastiği Bilgisi</label><input class="input" name="tireWinterInfo" value="${app.esc(existing?.tireWinterInfo || '')}" placeholder="Marka, ebat, diş derinliği..." /></div>
          <div class="form-group full"><label class="form-label">Notlar</label><textarea class="textarea" name="notes" style="min-height:60px;">${app.esc(existing?.notes || '')}</textarea></div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="vehForm">${isEdit ? 'Güncelle' : 'Kaydet'}</button>`,
      onOpen: (el) => {
        el.querySelector('#vehForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            make: fd.get('make').toString().trim(),
            model: fd.get('model').toString().trim(),
            plate: fd.get('plate').toString().trim().toUpperCase(),
            year: Number(fd.get('year')),
            fuelType: fd.get('fuelType').toString(),
            color: fd.get('color').toString().trim(),
            currentKm: Number(fd.get('currentKm') || 0),
            nextServiceKm: fd.get('nextServiceKm') ? Number(fd.get('nextServiceKm')) : '',
            nextServiceDate: fd.get('nextServiceDate').toString(),
            inspectionEnd: fd.get('inspectionEnd').toString(),
            insuranceEnd: fd.get('insuranceEnd').toString(),
            kaskoEnd: fd.get('kaskoEnd').toString(),
            tireSummerInfo: fd.get('tireSummerInfo').toString().trim(),
            tireWinterInfo: fd.get('tireWinterInfo').toString().trim(),
            currentTire: existing?.currentTire || 'summer',
            notes: fd.get('notes').toString().trim()
          };
          if (isEdit) {
            await NexusDB.update('vehicles', { ...existing, ...payload });
          } else {
            const added = await NexusDB.add('vehicles', payload);
            selectedVehicleId = added.id;
          }
          app.closeModal();
          app.toast(isEdit ? 'Araç güncellendi.' : 'Araç eklendi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  function openLogModal(veh, existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Bakım / Masraf Kaydını Düzenle' : `Yeni Kayıt – ${veh.plate}`,
      bodyHtml: `
        <form id="vlogForm" class="form-grid">
          <div class="form-group">
            <label class="form-label">Tür</label>
            <select class="select" name="type">
              ${Object.entries(LOG_TYPE_META).map(([k, v]) => `<option value="${k}" ${existing?.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">Tarih</label><input class="input" type="date" name="date" value="${app.esc(existing?.date || NexusDateUtil.isoDateOffset(0))}" required /></div>
          <div class="form-group full"><label class="form-label">İşlem Başlığı *</label><input class="input" name="title" value="${app.esc(existing?.title || '')}" placeholder="Örn: 60.000 km bakım" required /></div>
          <div class="form-group"><label class="form-label">Kilometre</label><input class="input" type="number" min="0" name="km" value="${app.esc(existing?.km ?? veh.currentKm ?? 0)}" /></div>
          <div class="form-group"><label class="form-label">Maliyet</label><input class="input" type="number" step="0.01" min="0" name="cost" value="${app.esc(existing?.cost ?? 0)}" /></div>
          <div class="form-group full"><label class="form-label">Servis / İstasyon</label><input class="input" name="provider" value="${app.esc(existing?.provider || '')}" /></div>
          <div class="form-group full"><label class="form-label">Notlar</label><textarea class="textarea" name="notes" style="min-height:64px;">${app.esc(existing?.notes || '')}</textarea></div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="vlogForm">${isEdit ? 'Güncelle' : 'Kaydet'}</button>`,
      onOpen: (el) => {
        el.querySelector('#vlogForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const kmVal = Number(fd.get('km') || 0);
          const payload = {
            vehicleId: veh.id,
            type: fd.get('type').toString(),
            date: fd.get('date').toString(),
            title: fd.get('title').toString().trim(),
            km: kmVal,
            cost: Number(fd.get('cost') || 0),
            provider: fd.get('provider').toString().trim(),
            notes: fd.get('notes').toString().trim()
          };
          if (!payload.title) return;
          if (isEdit) await NexusDB.update('vehicleLogs', { ...existing, ...payload });
          else await NexusDB.add('vehicleLogs', payload);

          if (kmVal > Number(veh.currentKm || 0)) {
            await NexusDB.update('vehicles', { ...veh, currentKm: kmVal });
          }
          app.closeModal();
          app.toast('Araç kaydı kaydedildi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  global.VehicleModule = { render, openVehicleModal };
})(window);
