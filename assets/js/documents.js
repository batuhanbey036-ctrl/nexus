/**
 * NEXUS ULTIMATE – Documents & Personal Vault Module (documents.js)
 * Kimlik, pasaport, sözleşme, poliçe ve kişisel belge yönetimi.
 */
(function (global) {
  'use strict';

  let search = '';
  let catFilter = 'all';

  async function render(container) {
    const app = global.NexusApp;
    const docs = await NexusDB.list('documents');

    const categories = Array.from(new Set(docs.map((d) => d.category || 'Diğer')));
    const expiringSoon = docs.filter((d) => d.expiryDate && app.daysUntil(d.expiryDate) <= 90).length;

    const filtered = docs
      .filter((d) => catFilter === 'all' || (d.category || 'Diğer') === catFilter)
      .filter((d) => {
        if (!search) return true;
        const q = search.toLowerCase();
        return `${d.title} ${d.docNumber || ''} ${d.category || ''} ${d.notes || ''} ${(d.tags || []).join(' ')}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'));

    container.innerHTML = `
      <div class="grid-3 mb-4">
        <div class="card kpi-card">
          <div class="kpi-top"><span>Toplam Belge</span><div class="kpi-icon cyan"><i data-lucide="folder-lock"></i></div></div>
          <div class="kpi-value">${docs.length}</div>
          <div class="kpi-foot">${categories.length} farklı kategori</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Yaklaşan Bitiş</span><div class="kpi-icon ${expiringSoon ? 'amber' : 'emerald'}"><i data-lucide="calendar-clock"></i></div></div>
          <div class="kpi-value ${expiringSoon ? 'text-amber' : 'text-emerald'}">${expiringSoon}</div>
          <div class="kpi-foot">90 gün içinde yenilenecek</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Bulut Depolama</span><div class="kpi-icon violet"><i data-lucide="cloud"></i></div></div>
          <div class="kpi-value" style="font-size:18px;">${global.NexusSupabase?.getSession?.() ? 'Supabase Bağlı' : 'Yerel IndexedDB'}</div>
          <div class="kpi-foot">Tarayıcıda şifreli/izole saklama</div>
        </div>
      </div>

      <div class="module-toolbar">
        <div class="flex items-center gap-2 flex-wrap" style="flex:1;">
          <div class="search-box" style="max-width:320px;">
            <i data-lucide="search"></i>
            <input class="input" id="docSearchInput" placeholder="Belge, numara veya etiket ara..." value="${app.esc(search)}" />
          </div>
          <select class="select" id="docCatSel" style="width:180px;">
            <option value="all" ${catFilter === 'all' ? 'selected' : ''}>Tüm Kategoriler</option>
            ${categories.map((c) => `<option value="${app.esc(c)}" ${catFilter === c ? 'selected' : ''}>${app.esc(c)}</option>`).join('')}
          </select>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-sm" type="button" id="docCsvBtn"><i data-lucide="download"></i>CSV</button>
          <button class="btn btn-primary btn-sm" type="button" id="addDocBtn"><i data-lucide="plus"></i>Belge Ekle</button>
        </div>
      </div>

      <div class="grid-3">
        ${filtered.length ? filtered.map((d) => {
          const days = d.expiryDate ? app.daysUntil(d.expiryDate) : null;
          const cls = days === null ? 'cyan' : days < 0 ? 'rose' : days <= 60 ? 'amber' : 'emerald';
          const statusLabel = days === null ? 'Süresiz' : days < 0 ? `Süresi doldu` : `${days} gün`;
          return `
            <div class="card">
              <div class="flex items-center justify-between gap-2 mb-2">
                <span class="badge cyan">${app.esc(d.category || 'Diğer')}</span>
                <span class="badge ${cls}">${statusLabel}</span>
              </div>
              <h3 style="margin:6px 0 4px;font-size:15.5px;">${app.esc(d.title)}</h3>
              ${d.docNumber ? `<div class="mono text-muted" style="font-size:12px;">No: ${app.esc(d.docNumber)}</div>` : ''}
              ${d.notes ? `<p class="text-secondary" style="font-size:12.5px;margin:8px 0;">${app.esc(d.notes)}</p>` : ''}
              <div class="flex items-center justify-between gap-2 mt-3" style="padding-top:10px;border-top:1px solid var(--border-subtle);">
                <small class="text-muted">${d.expiryDate ? `Bitiş: ${app.formatShortDateTR(d.expiryDate)}` : 'Bitiş yok'}</small>
                <div class="flex gap-1" style="gap:4px;">
                  ${d.fileDataUrl ? `<a class="icon-btn sm" href="${app.esc(d.fileDataUrl)}" download="${app.esc(d.fileName || 'belge')}" title="Ekli dosyayı indir"><i data-lucide="paperclip"></i></a>` : ''}
                  <button class="icon-btn sm" type="button" data-doc-edit="${app.esc(d.id)}"><i data-lucide="pencil"></i></button>
                  <button class="icon-btn sm" type="button" data-doc-del="${app.esc(d.id)}"><i data-lucide="trash-2"></i></button>
                </div>
              </div>
            </div>
          `;
        }).join('') : '<div class="card empty-state"><i data-lucide="folder-open"></i><p>Kayıtlı belge bulunmuyor.</p></div>'}
      </div>
    `;

    document.getElementById('docSearchInput')?.addEventListener('input', (e) => {
      search = e.target.value;
      clearTimeout(container._dTimer);
      container._dTimer = setTimeout(() => app.rerenderCurrent(), 180);
    });
    document.getElementById('docCatSel')?.addEventListener('change', (e) => {
      catFilter = e.target.value;
      app.rerenderCurrent();
    });
    document.getElementById('docCsvBtn')?.addEventListener('click', async () => {
      const c = await NexusDB.downloadCSV('documents', 'nexus-belgeler.csv');
      app.toast(`${c} belge CSV olarak indirildi.`, 'success');
    });
    document.getElementById('addDocBtn')?.addEventListener('click', () => openDocModal());

    container.querySelectorAll('[data-doc-edit]').forEach((b) => {
      b.onclick = async () => {
        const d = await NexusDB.get('documents', b.dataset.docEdit);
        if (d) openDocModal(d);
      };
    });
    container.querySelectorAll('[data-doc-del]').forEach((b) => {
      b.onclick = async () => {
        const ok = await app.confirmDialog({ title: 'Belgeyi Sil', message: 'Bu belge kaydını silmek istediğinize emin misiniz?', confirmText: 'Sil' });
        if (!ok) return;
        await NexusDB.remove('documents', b.dataset.docDel);
        app.toast('Belge silindi.', 'info');
        app.rerenderCurrent();
      };
    });
  }

  function openDocModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Belgeyi Düzenle' : 'Yeni Belge Ekle',
      bodyHtml: `
        <form id="docForm" class="form-grid">
          <div class="form-group full"><label class="form-label">Belge Adı *</label><input class="input" name="title" value="${app.esc(existing?.title || '')}" required /></div>
          <div class="form-group"><label class="form-label">Kategori</label>
            <select class="select" name="category">
              ${['Kimlik & Resmi', 'Sözleşme', 'Sigorta', 'Fatura & Garanti', 'Sağlık', 'Eğitim', 'Diğer'].map((c) => `<option ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">Belge No</label><input class="input mono" name="docNumber" value="${app.esc(existing?.docNumber || '')}" /></div>
          <div class="form-group"><label class="form-label">Düzenlenme Tarihi</label><input class="input" type="date" name="issueDate" value="${app.esc(existing?.issueDate || '')}" /></div>
          <div class="form-group"><label class="form-label">Geçerlilik Bitiş</label><input class="input" type="date" name="expiryDate" value="${app.esc(existing?.expiryDate || '')}" /></div>
          <div class="form-group full"><label class="form-label">Dosya Eki (Opsiyonel, max 1 MB yerel)</label><input class="input" type="file" id="docFileInput" /></div>
          <div class="form-group full"><label class="form-label">Notlar</label><textarea class="textarea" name="notes" style="min-height:64px;">${app.esc(existing?.notes || '')}</textarea></div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="docForm">${isEdit ? 'Güncelle' : 'Kaydet'}</button>`,
      onOpen: (el) => {
        let attachedData = existing?.fileDataUrl || '';
        let attachedName = existing?.fileName || '';
        el.querySelector('#docFileInput').addEventListener('change', (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (f.size > 1024 * 1024) {
            app.toast('Yerel saklama için dosya 1 MB altında olmalıdır (Supabase Storage ile daha büyük dosyalar desteklenir).', 'warning', 4500);
            e.target.value = '';
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            attachedData = reader.result;
            attachedName = f.name;
          };
          reader.readAsDataURL(f);
        });

        el.querySelector('#docForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            title: fd.get('title').toString().trim(),
            category: fd.get('category').toString(),
            docNumber: fd.get('docNumber').toString().trim(),
            issueDate: fd.get('issueDate').toString(),
            expiryDate: fd.get('expiryDate').toString(),
            notes: fd.get('notes').toString().trim(),
            fileDataUrl: attachedData,
            fileName: attachedName
          };
          if (!payload.title) return;
          if (isEdit) await NexusDB.update('documents', { ...existing, ...payload });
          else await NexusDB.add('documents', payload);
          app.closeModal();
          app.toast(isEdit ? 'Belge güncellendi.' : 'Belge kasaya eklendi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  global.DocumentsModule = { render, openDocModal };
})(window);
