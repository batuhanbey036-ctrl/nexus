/**
 * NEXUS – Home Management Module (home.js)
 * Alışveriş listesi, ev envanteri, ürün stokları, garanti takibi, servis kayıtları ve bakım hatırlatmaları.
 */
(function (global) {
  'use strict';

  let activeTab = 'shopping';

  async function render(container) {
    const app = global.NexusApp;
    const [shopping, inventory, serviceRecords] = await Promise.all([
      NexusDB.list('shopping'),
      NexusDB.list('inventory'),
      NexusDB.list('serviceRecords')
    ]);

    const uncheckedCount = shopping.filter((s) => !s.checked).length;
    const lowStockCount = inventory.filter((i) => Number(i.quantity) <= Number(i.minQuantity || 0)).length;
    const warrantyAlerts = inventory.filter((i) => i.warrantyEnd && app.daysUntil(i.warrantyEnd) <= 60).length;
    const pendingServices = serviceRecords.filter((s) => s.status !== 'done').length;

    container.innerHTML = `
      <div class="grid-4 mb-4">
        <div class="card kpi-card">
          <div class="kpi-top"><span>Alınacak Ürün</span><div class="kpi-icon amber"><i data-lucide="shopping-cart"></i></div></div>
          <div class="kpi-value">${uncheckedCount}</div>
          <div class="kpi-foot">Toplam ${shopping.length} satır</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Düşük Stok</span><div class="kpi-icon ${lowStockCount ? 'rose' : 'emerald'}"><i data-lucide="package-open"></i></div></div>
          <div class="kpi-value ${lowStockCount ? 'text-rose' : 'text-emerald'}">${lowStockCount}</div>
          <div class="kpi-foot">Toplam ${inventory.length} envanter</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Garanti Uyarısı</span><div class="kpi-icon violet"><i data-lucide="shield-alert"></i></div></div>
          <div class="kpi-value">${warrantyAlerts}</div>
          <div class="kpi-foot">60 gün içinde biten</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Bakım Hatırlatma</span><div class="kpi-icon"><i data-lucide="wrench"></i></div></div>
          <div class="kpi-value">${pendingServices}</div>
          <div class="kpi-foot">Bekleyen servis/kontrol</div>
        </div>
      </div>

      <div class="module-toolbar">
        <div class="tab-bar">
          <button class="tab-btn ${activeTab === 'shopping' ? 'active' : ''}" data-htab="shopping"><i data-lucide="shopping-cart"></i>Alışveriş</button>
          <button class="tab-btn ${activeTab === 'inventory' ? 'active' : ''}" data-htab="inventory"><i data-lucide="package"></i>Envanter &amp; Stok</button>
          <button class="tab-btn ${activeTab === 'warranty' ? 'active' : ''}" data-htab="warranty"><i data-lucide="shield-check"></i>Garanti Takibi</button>
          <button class="tab-btn ${activeTab === 'service' ? 'active' : ''}" data-htab="service"><i data-lucide="wrench"></i>Servis &amp; Bakım</button>
        </div>
        <div class="flex gap-2" id="homeActionArea"></div>
      </div>

      <div id="homeTabBody"></div>
    `;

    container.querySelectorAll('[data-htab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.htab;
        app.rerenderCurrent();
      });
    });

    const body = document.getElementById('homeTabBody');
    const actionArea = document.getElementById('homeActionArea');

    if (activeTab === 'shopping') renderShopping(body, actionArea, shopping);
    else if (activeTab === 'inventory') renderInventory(body, actionArea, inventory);
    else if (activeTab === 'warranty') renderWarranty(body, actionArea, inventory);
    else renderService(body, actionArea, serviceRecords);
  }

  /* ---------------- Alışveriş Listesi ---------------- */
  function renderShopping(body, actionArea, shopping) {
    const app = global.NexusApp;
    const estTotal = shopping.filter((s) => !s.checked).reduce((s, i) => s + (Number(i.price || 0) * Number(i.quantity || 1)), 0);

    actionArea.innerHTML = `
      <button class="btn btn-sm" type="button" id="clearCheckedShopBtn"><i data-lucide="trash-2"></i>Alınanları Temizle</button>
      <button class="btn btn-primary btn-sm" type="button" id="addShopBtn"><i data-lucide="plus"></i>Ürün Ekle</button>
    `;

    const grouped = {};
    shopping
      .sort((a, b) => Number(a.checked) - Number(b.checked) || Number(b.urgent) - Number(a.urgent))
      .forEach((s) => {
        const cat = s.category || 'Genel';
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(s);
      });

    body.innerHTML = `
      <div class="card mb-4">
        <form class="inline-add-bar" id="homeQuickShopForm">
          <input class="input" id="homeQuickShopName" placeholder="Alışveriş ürünü yaz (ör: Domates)..." required />
          <input class="input" id="homeQuickShopQty" type="number" min="1" value="1" style="max-width:74px;" />
          <button class="btn btn-primary btn-sm" type="submit"><i data-lucide="plus"></i>Ekle</button>
        </form>
        ${estTotal > 0 ? `<div class="mt-2 text-muted" style="font-size:12px;">Tahmini kalan sepet tutarı: <strong class="text-cyan tabular">${app.formatMoney(estTotal)}</strong></div>` : ''}
      </div>

      ${Object.keys(grouped).length ? `
        <div class="grid-2">
          ${Object.entries(grouped).map(([cat, rows]) => `
            <div class="card">
              <div class="card-header" style="margin-bottom:12px;">
                <h3 class="card-title"><i data-lucide="tag"></i>${app.esc(cat)}</h3>
                <span class="badge">${rows.filter((r) => !r.checked).length}/${rows.length}</span>
              </div>
              <div class="list-stack">
                ${rows.map((s) => `
                  <div class="list-item ${s.checked ? 'completed' : ''}">
                    <button class="check-circle ${s.checked ? 'checked' : ''}" type="button" data-shop-toggle="${app.esc(s.id)}">
                      <i data-lucide="check"></i>
                    </button>
                    <div class="item-body">
                      <div class="item-title">${app.esc(s.name)}</div>
                      <div class="item-meta">
                        <span>${s.quantity || 1} ${app.esc(s.unit || 'Adet')}</span>
                        ${Number(s.price) > 0 ? `<span class="tabular">• ${app.formatMoney(s.price)}</span>` : ''}
                      </div>
                    </div>
                    ${s.urgent ? '<span class="badge rose">Acil</span>' : ''}
                    <button class="icon-btn sm" type="button" data-shop-edit="${app.esc(s.id)}"><i data-lucide="pencil"></i></button>
                    <button class="icon-btn sm" type="button" data-shop-del="${app.esc(s.id)}"><i data-lucide="trash-2"></i></button>
                  </div>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      ` : '<div class="card empty-state"><i data-lucide="shopping-bag"></i><p>Alışveriş listeniz boş.</p></div>'}
    `;

    document.getElementById('addShopBtn')?.addEventListener('click', () => openShoppingModal());
    document.getElementById('clearCheckedShopBtn')?.addEventListener('click', async () => {
      const checked = shopping.filter((s) => s.checked);
      if (!checked.length) {
        app.toast('Temizlenecek işaretli ürün yok.', 'info');
        return;
      }
      for (const s of checked) await NexusDB.remove('shopping', s.id);
      app.toast(`${checked.length} işaretli ürün temizlendi.`, 'success');
      app.rerenderCurrent();
    });
    document.getElementById('homeQuickShopForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('homeQuickShopName').value.trim();
      const qty = Number(document.getElementById('homeQuickShopQty').value) || 1;
      if (!name) return;
      await NexusDB.add('shopping', { name, quantity: qty, unit: 'Adet', category: 'Genel', checked: false, urgent: false, price: 0 });
      app.toast('Ürün eklendi.', 'success');
      app.rerenderCurrent();
    });
    body.querySelectorAll('[data-shop-toggle]').forEach((b) => {
      b.onclick = async () => {
        const s = await NexusDB.get('shopping', b.dataset.shopToggle);
        if (s) await NexusDB.update('shopping', { ...s, checked: !s.checked });
        app.rerenderCurrent();
      };
    });
    body.querySelectorAll('[data-shop-edit]').forEach((b) => {
      b.onclick = async () => {
        const s = await NexusDB.get('shopping', b.dataset.shopEdit);
        if (s) openShoppingModal(s);
      };
    });
    body.querySelectorAll('[data-shop-del]').forEach((b) => {
      b.onclick = async () => {
        await NexusDB.remove('shopping', b.dataset.shopDel);
        app.rerenderCurrent();
      };
    });
  }

  /* ---------------- Ev Envanteri & Stok ---------------- */
  function renderInventory(body, actionArea, inventory) {
    const app = global.NexusApp;
    actionArea.innerHTML = `
      <button class="btn btn-sm" type="button" id="invCsvBtn"><i data-lucide="download"></i>CSV</button>
      <button class="btn btn-primary btn-sm" type="button" id="addInvBtn"><i data-lucide="plus"></i>Envanter / Stok Ekle</button>
    `;

    body.innerHTML = `
      <div class="card">
        ${inventory.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Ürün</th><th>Kategori</th><th>Konum</th><th>Stok Durumu</th><th>Fiyat</th><th style="text-align:right;">İşlem</th></tr>
              </thead>
              <tbody>
                ${inventory.map((it) => {
                  const low = Number(it.quantity) <= Number(it.minQuantity || 0);
                  return `
                    <tr>
                      <td>
                        <strong>${app.esc(it.name)}</strong>
                        ${it.serialNumber ? `<div class="text-muted mono" style="font-size:11px;">SN: ${app.esc(it.serialNumber)}</div>` : ''}
                      </td>
                      <td><span class="badge">${app.esc(it.category || 'Genel')}</span></td>
                      <td class="text-muted">${app.esc(it.location || '—')}</td>
                      <td>
                        <div class="flex items-center gap-2">
                          <button class="icon-btn sm" type="button" data-qty-step="${app.esc(it.id)}" data-delta="-1">-</button>
                          <span class="tabular" style="min-width:56px;text-align:center;font-weight:700;">${it.quantity} ${app.esc(it.unit || '')}</span>
                          <button class="icon-btn sm" type="button" data-qty-step="${app.esc(it.id)}" data-delta="1">+</button>
                          ${low ? '<span class="badge rose">Düşük</span>' : ''}
                        </div>
                      </td>
                      <td class="tabular">${it.purchasePrice ? app.formatMoney(it.purchasePrice) : '—'}</td>
                      <td style="text-align:right;">
                        <div class="item-actions" style="justify-content:flex-end;">
                          <button class="icon-btn sm" type="button" data-inv-edit="${app.esc(it.id)}"><i data-lucide="pencil"></i></button>
                          <button class="icon-btn sm" type="button" data-inv-del="${app.esc(it.id)}"><i data-lucide="trash-2"></i></button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="empty-state"><i data-lucide="package"></i><p>Ev envanteri kaydı yok.</p></div>'}
      </div>
    `;

    document.getElementById('addInvBtn')?.addEventListener('click', () => openInventoryModal());
    document.getElementById('invCsvBtn')?.addEventListener('click', async () => {
      const c = await NexusDB.downloadCSV('inventory', 'nexus-ev-envanteri.csv');
      app.toast(`${c} kayıt CSV olarak indirildi.`, 'success');
    });
    body.querySelectorAll('[data-qty-step]').forEach((b) => {
      b.onclick = async () => {
        const it = await NexusDB.get('inventory', b.dataset.qtyStep);
        if (!it) return;
        const nextQty = Math.max(0, Number(it.quantity || 0) + Number(b.dataset.delta));
        await NexusDB.update('inventory', { ...it, quantity: nextQty });
        app.rerenderCurrent();
      };
    });
    body.querySelectorAll('[data-inv-edit]').forEach((b) => {
      b.onclick = async () => {
        const it = await NexusDB.get('inventory', b.dataset.invEdit);
        if (it) openInventoryModal(it);
      };
    });
    body.querySelectorAll('[data-inv-del]').forEach((b) => {
      b.onclick = async () => {
        await NexusDB.remove('inventory', b.dataset.invDel);
        app.toast('Kayıt silindi.', 'info');
        app.rerenderCurrent();
      };
    });
  }

  /* ---------------- Garanti Takibi ---------------- */
  function renderWarranty(body, actionArea, inventory) {
    const app = global.NexusApp;
    actionArea.innerHTML = `<button class="btn btn-primary btn-sm" type="button" id="addWarBtn"><i data-lucide="plus"></i>Garantili Ürün Ekle</button>`;
    const withWarranty = inventory
      .filter((i) => i.warrantyEnd)
      .sort((a, b) => a.warrantyEnd.localeCompare(b.warrantyEnd));

    body.innerHTML = `
      <div class="grid-3">
        ${withWarranty.length ? withWarranty.map((i) => {
          const days = app.daysUntil(i.warrantyEnd);
          const cls = days < 0 ? 'rose' : days <= 60 ? 'amber' : 'emerald';
          const status = days < 0 ? `Süresi doldu (${Math.abs(days)} gün önce)` : `${days} gün kaldı`;
          const pct = days < 0 ? 100 : Math.max(8, Math.min(100, Math.round((days / 730) * 100)));
          return `
            <div class="card">
              <div class="flex items-center justify-between gap-2 mb-2">
                <strong>${app.esc(i.name)}</strong>
                <span class="badge ${cls}">${days < 0 ? 'Bitti' : days <= 60 ? 'Yaklaşıyor' : 'Aktif'}</span>
              </div>
              <div class="text-muted" style="font-size:12px;">${app.esc(i.location || '')} ${i.serialNumber ? `• SN: ${app.esc(i.serialNumber)}` : ''}</div>
              <div class="mt-3 mb-2" style="font-size:13px;">Bitiş: <strong>${app.formatDateTR(i.warrantyEnd)}</strong></div>
              <div class="progress mb-2"><div class="progress-bar ${cls}" style="width:${pct}%;"></div></div>
              <div class="flex items-center justify-between">
                <small class="text-${cls}">${status}</small>
                <button class="icon-btn sm" type="button" data-war-edit="${app.esc(i.id)}"><i data-lucide="pencil"></i></button>
              </div>
            </div>
          `;
        }).join('') : '<div class="card empty-state"><i data-lucide="shield"></i><p>Garanti bitiş tarihi girilmiş ürün yok.</p></div>'}
      </div>
    `;

    document.getElementById('addWarBtn')?.addEventListener('click', () => openInventoryModal());
    body.querySelectorAll('[data-war-edit]').forEach((b) => {
      b.onclick = async () => {
        const it = await NexusDB.get('inventory', b.dataset.warEdit);
        if (it) openInventoryModal(it);
      };
    });
  }

  /* ---------------- Servis & Bakım Hatırlatmaları ---------------- */
  function renderService(body, actionArea, records) {
    const app = global.NexusApp;
    actionArea.innerHTML = `<button class="btn btn-primary btn-sm" type="button" id="addSrvBtn"><i data-lucide="plus"></i>Servis / Bakım Ekle</button>`;
    const sorted = records.sort((a, b) => (a.status === 'done') - (b.status === 'done') || (a.nextDueDate || '9999').localeCompare(b.nextDueDate || '9999'));

    body.innerHTML = `
      <div class="list-stack">
        ${sorted.length ? sorted.map((r) => {
          const days = app.daysUntil(r.nextDueDate);
          const done = r.status === 'done';
          return `
            <div class="card">
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div class="flex items-center gap-2 mb-2">
                    <span class="badge ${done ? 'emerald' : days !== null && days <= 30 ? 'amber' : 'cyan'}">${r.type === 'reminder' ? 'Bakım Hatırlatma' : 'Servis Kaydı'}</span>
                    <strong>${app.esc(r.itemName)}</strong>
                  </div>
                  <div class="text-muted" style="font-size:12.5px;">
                    ${app.esc(r.category || 'Genel')} • ${app.esc(r.provider || 'Belirtilmedi')}
                    ${r.date ? ` • Son işlem: ${app.formatDateTR(r.date)}` : ''}
                  </div>
                  ${r.notes ? `<div style="font-size:13px;color:var(--text-secondary);margin-top:6px;">${app.esc(r.notes)}</div>` : ''}
                </div>
                <div class="flex items-center gap-2">
                  ${r.nextDueDate ? `<span class="badge ${days !== null && days <= 20 && !done ? 'rose' : ''}">Sonraki: ${app.formatShortDateTR(r.nextDueDate)}</span>` : ''}
                  ${Number(r.cost) > 0 ? `<strong class="tabular">${app.formatMoney(r.cost)}</strong>` : ''}
                  <button class="btn btn-sm ${done ? '' : 'btn-success'}" type="button" data-srv-toggle="${app.esc(r.id)}">${done ? 'Tamamlandı' : 'Tamamla'}</button>
                  <button class="icon-btn sm" type="button" data-srv-edit="${app.esc(r.id)}"><i data-lucide="pencil"></i></button>
                  <button class="icon-btn sm" type="button" data-srv-del="${app.esc(r.id)}"><i data-lucide="trash-2"></i></button>
                </div>
              </div>
            </div>
          `;
        }).join('') : '<div class="card empty-state"><i data-lucide="wrench"></i><p>Servis veya bakım hatırlatması yok.</p></div>'}
      </div>
    `;

    document.getElementById('addSrvBtn')?.addEventListener('click', () => openServiceModal());
    body.querySelectorAll('[data-srv-toggle]').forEach((b) => {
      b.onclick = async () => {
        const r = await NexusDB.get('serviceRecords', b.dataset.srvToggle);
        if (!r) return;
        await NexusDB.update('serviceRecords', { ...r, status: r.status === 'done' ? 'pending' : 'done' });
        app.rerenderCurrent();
      };
    });
    body.querySelectorAll('[data-srv-edit]').forEach((b) => {
      b.onclick = async () => {
        const r = await NexusDB.get('serviceRecords', b.dataset.srvEdit);
        if (r) openServiceModal(r);
      };
    });
    body.querySelectorAll('[data-srv-del]').forEach((b) => {
      b.onclick = async () => {
        await NexusDB.remove('serviceRecords', b.dataset.srvDel);
        app.toast('Servis kaydı silindi.', 'info');
        app.rerenderCurrent();
      };
    });
  }

  /* ---------------- Modallar ---------------- */
  function openShoppingModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Ürünü Düzenle' : 'Alışveriş Ürünü Ekle',
      bodyHtml: `
        <form id="shopForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Ürün Adı *</label>
            <input class="input" name="name" value="${app.esc(existing?.name || '')}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Miktar</label>
            <input class="input" type="number" step="0.5" min="0.5" name="quantity" value="${app.esc(existing?.quantity ?? 1)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Birim</label>
            <select class="select" name="unit">
              ${['Adet', 'Kg', 'Gram', 'Litre', 'Paket', 'Kutu', 'Şişe'].map((u) => `<option ${existing?.unit === u ? 'selected' : ''}>${u}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Kategori</label>
            <select class="select" name="category">
              ${['Genel', 'Gıda', 'Süt & Kahvaltılık', 'Sebze & Meyve', 'İçecek', 'Temizlik', 'Ev & Hırdavat', 'Kişisel Bakım'].map((c) => `<option ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Tahmini Birim Fiyat</label>
            <input class="input" type="number" step="0.01" min="0" name="price" value="${app.esc(existing?.price ?? 0)}" />
          </div>
          <div class="form-group full">
            <label class="flex items-center gap-2" style="cursor:pointer;">
              <input type="checkbox" name="urgent" ${existing?.urgent ? 'checked' : ''} />
              <span>Acil ihtiyaç olarak işaretle</span>
            </label>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="shopForm">${isEdit ? 'Güncelle' : 'Ekle'}</button>`,
      onOpen: (el) => {
        el.querySelector('#shopForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            name: fd.get('name').toString().trim(),
            quantity: Number(fd.get('quantity') || 1),
            unit: fd.get('unit').toString(),
            category: fd.get('category').toString(),
            price: Number(fd.get('price') || 0),
            urgent: fd.get('urgent') === 'on',
            checked: existing ? Boolean(existing.checked) : false
          };
          if (!payload.name) return;
          if (isEdit) await NexusDB.update('shopping', { ...existing, ...payload });
          else await NexusDB.add('shopping', payload);
          app.closeModal();
          app.toast(isEdit ? 'Ürün güncellendi.' : 'Alışveriş listesine eklendi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  function openInventoryModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Envanter Kaydını Düzenle' : 'Yeni Envanter / Stok',
      size: 'lg',
      bodyHtml: `
        <form id="invForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Ürün / Cihaz Adı *</label>
            <input class="input" name="name" value="${app.esc(existing?.name || '')}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Kategori</label>
            <select class="select" name="category">
              ${['Elektronik', 'Beyaz Eşya', 'Mutfak', 'Temizlik Stoku', 'Aydınlatma', 'Mobilya', 'Hırdavat', 'Diğer'].map((c) => `<option ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Konum</label>
            <input class="input" name="location" value="${app.esc(existing?.location || '')}" placeholder="Salon, Mutfak, Depo..." />
          </div>
          <div class="form-group">
            <label class="form-label">Mevcut Miktar</label>
            <input class="input" type="number" min="0" name="quantity" value="${app.esc(existing?.quantity ?? 1)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Minimum Stok Uyarısı</label>
            <input class="input" type="number" min="0" name="minQuantity" value="${app.esc(existing?.minQuantity ?? 1)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Birim</label>
            <input class="input" name="unit" value="${app.esc(existing?.unit || 'Adet')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Seri No</label>
            <input class="input" name="serialNumber" value="${app.esc(existing?.serialNumber || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Alış Tarihi</label>
            <input class="input" type="date" name="purchaseDate" value="${app.esc(existing?.purchaseDate || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Alış Fiyatı</label>
            <input class="input" type="number" step="0.01" min="0" name="purchasePrice" value="${app.esc(existing?.purchasePrice ?? 0)}" />
          </div>
          <div class="form-group full">
            <label class="form-label">Garanti Bitiş Tarihi</label>
            <input class="input" type="date" name="warrantyEnd" value="${app.esc(existing?.warrantyEnd || '')}" />
          </div>
          <div class="form-group full">
            <label class="form-label">Notlar</label>
            <textarea class="textarea" name="notes" style="min-height:64px;">${app.esc(existing?.notes || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="invForm">${isEdit ? 'Güncelle' : 'Kaydet'}</button>`,
      onOpen: (el) => {
        el.querySelector('#invForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            name: fd.get('name').toString().trim(),
            category: fd.get('category').toString(),
            location: fd.get('location').toString().trim(),
            quantity: Number(fd.get('quantity') || 0),
            minQuantity: Number(fd.get('minQuantity') || 0),
            unit: fd.get('unit').toString().trim(),
            serialNumber: fd.get('serialNumber').toString().trim(),
            purchaseDate: fd.get('purchaseDate').toString(),
            purchasePrice: Number(fd.get('purchasePrice') || 0),
            warrantyEnd: fd.get('warrantyEnd').toString(),
            notes: fd.get('notes').toString().trim()
          };
          if (!payload.name) return;
          if (isEdit) await NexusDB.update('inventory', { ...existing, ...payload });
          else await NexusDB.add('inventory', payload);
          app.closeModal();
          app.toast(isEdit ? 'Envanter güncellendi.' : 'Envanter eklendi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  function openServiceModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Servis Kaydını Düzenle' : 'Yeni Servis / Bakım Kaydı',
      bodyHtml: `
        <form id="srvForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Cihaz / Alan *</label>
            <input class="input" name="itemName" value="${app.esc(existing?.itemName || '')}" placeholder="Örn: Kombi, Klima, Su Arıtma" required />
          </div>
          <div class="form-group">
            <label class="form-label">Tür</label>
            <select class="select" name="type">
              <option value="reminder" ${existing?.type === 'reminder' ? 'selected' : ''}>Bakım Hatırlatma</option>
              <option value="service" ${existing?.type === 'service' ? 'selected' : ''}>Servis Kaydı</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Kategori</label>
            <input class="input" name="category" value="${app.esc(existing?.category || 'Isıtma & Soğutma')}" />
          </div>
          <div class="form-group">
            <label class="form-label">İşlem Tarihi</label>
            <input class="input" type="date" name="date" value="${app.esc(existing?.date || NexusDateUtil.isoDateOffset(0))}" />
          </div>
          <div class="form-group">
            <label class="form-label">Sonraki Bakım Tarihi</label>
            <input class="input" type="date" name="nextDueDate" value="${app.esc(existing?.nextDueDate || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Servis / Firma</label>
            <input class="input" name="provider" value="${app.esc(existing?.provider || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Maliyet</label>
            <input class="input" type="number" step="0.01" min="0" name="cost" value="${app.esc(existing?.cost ?? 0)}" />
          </div>
          <div class="form-group full">
            <label class="form-label">Notlar</label>
            <textarea class="textarea" name="notes" style="min-height:66px;">${app.esc(existing?.notes || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="srvForm">${isEdit ? 'Güncelle' : 'Kaydet'}</button>`,
      onOpen: (el) => {
        el.querySelector('#srvForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            itemName: fd.get('itemName').toString().trim(),
            type: fd.get('type').toString(),
            category: fd.get('category').toString().trim(),
            date: fd.get('date').toString(),
            nextDueDate: fd.get('nextDueDate').toString(),
            provider: fd.get('provider').toString().trim(),
            cost: Number(fd.get('cost') || 0),
            status: existing?.status || (fd.get('type') === 'reminder' ? 'pending' : 'done'),
            notes: fd.get('notes').toString().trim()
          };
          if (!payload.itemName) return;
          if (isEdit) await NexusDB.update('serviceRecords', { ...existing, ...payload });
          else await NexusDB.add('serviceRecords', payload);
          app.closeModal();
          app.toast('Servis kaydı kaydedildi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  global.HomeModule = { render, openShoppingModal };
})(window);
