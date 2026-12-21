/**
 * NEXUS – Notes Module (notes.js)
 * Hızlı not, kategori, etiket, arama, sabitleme, düzenleme ve silme.
 */
(function (global) {
  'use strict';

  let search = '';
  let catFilter = 'all';
  let tagFilter = 'all';

  async function render(container) {
    const app = global.NexusApp;
    const notes = await NexusDB.list('notes');

    const categories = Array.from(new Set(notes.map((n) => n.category || 'Genel')));
    const tags = Array.from(new Set(notes.flatMap((n) => Array.isArray(n.tags) ? n.tags : []))).sort();

    const filtered = notes
      .filter((n) => catFilter === 'all' || (n.category || 'Genel') === catFilter)
      .filter((n) => tagFilter === 'all' || (Array.isArray(n.tags) && n.tags.includes(tagFilter)))
      .filter((n) => {
        if (!search) return true;
        const q = search.toLowerCase();
        return `${n.title} ${n.content} ${n.category || ''} ${(n.tags || []).join(' ')}`.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));

    const pinned = filtered.filter((n) => n.pinned);
    const others = filtered.filter((n) => !n.pinned);

    const renderNoteCard = (n) => `
      <div class="note-card" style="border-top-color:${app.esc(n.color || '#06b6d4')};">
        <div class="flex items-center justify-between gap-2">
          <strong style="font-size:15px;">${app.esc(n.title)}</strong>
          <div class="flex items-center gap-1" style="gap:4px;">
            <button class="icon-btn sm" type="button" data-note-pin="${app.esc(n.id)}" title="${n.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}" style="${n.pinned ? 'color:var(--accent-1-bright);border-color:var(--border-accent);' : ''}">
              <i data-lucide="pin"></i>
            </button>
            <button class="icon-btn sm" type="button" data-note-copy="${app.esc(n.id)}" title="Kopyala"><i data-lucide="copy"></i></button>
            <button class="icon-btn sm" type="button" data-note-edit="${app.esc(n.id)}" title="Düzenle"><i data-lucide="pencil"></i></button>
            <button class="icon-btn sm" type="button" data-note-del="${app.esc(n.id)}" title="Sil"><i data-lucide="trash-2"></i></button>
          </div>
        </div>
        <div class="note-content">${app.esc(n.content)}</div>
        <div class="flex items-center justify-between gap-2 flex-wrap" style="margin-top:auto;">
          <div class="note-tags">
            <span class="badge cyan">${app.esc(n.category || 'Genel')}</span>
            ${(n.tags || []).map((t) => `<span class="badge" style="cursor:pointer;" data-filter-tag="${app.esc(t)}">#${app.esc(t)}</span>`).join('')}
          </div>
          <small class="text-muted" style="font-size:11px;">${app.formatShortDateTR(n.updatedAt || n.createdAt)}</small>
        </div>
      </div>
    `;

    container.innerHTML = `
      <div class="card mb-4">
        <form id="quickNoteForm" class="flex gap-2 flex-wrap" style="flex-direction:column;">
          <div class="flex gap-2 flex-wrap">
            <input class="input" id="qnTitle" placeholder="Hızlı not başlığı..." style="flex:2;min-width:180px;" required />
            <input class="input" id="qnCat" placeholder="Kategori (ör: İş)" value="Kişisel" style="flex:1;min-width:120px;" />
            <input class="input" id="qnTags" placeholder="Etiketler (virgülle)" style="flex:1;min-width:150px;" />
          </div>
          <div class="flex gap-2 flex-wrap">
            <textarea class="textarea" id="qnContent" placeholder="Aklınızdakini hemen yazın..." style="min-height:62px;flex:1;min-width:220px;" required></textarea>
            <button class="btn btn-primary" type="submit" style="align-self:flex-end;"><i data-lucide="plus"></i>Not Ekle</button>
          </div>
        </form>
      </div>

      <div class="module-toolbar">
        <div class="flex items-center gap-2 flex-wrap" style="flex:1;">
          <div class="search-box" style="max-width:320px;">
            <i data-lucide="search"></i>
            <input class="input" id="noteSearchInput" placeholder="Not, içerik veya etiket ara..." value="${app.esc(search)}" />
          </div>
          <select class="select" id="noteCatSel" style="width:160px;">
            <option value="all" ${catFilter === 'all' ? 'selected' : ''}>Tüm Kategoriler</option>
            ${categories.map((c) => `<option value="${app.esc(c)}" ${catFilter === c ? 'selected' : ''}>${app.esc(c)}</option>`).join('')}
          </select>
          <select class="select" id="noteTagSel" style="width:160px;">
            <option value="all" ${tagFilter === 'all' ? 'selected' : ''}>Tüm Etiketler</option>
            ${tags.map((t) => `<option value="${app.esc(t)}" ${tagFilter === t ? 'selected' : ''}>#${app.esc(t)}</option>`).join('')}
          </select>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-sm" type="button" id="notesCsvBtn"><i data-lucide="download"></i>CSV</button>
          <button class="btn btn-primary btn-sm" type="button" id="addNoteModalBtn"><i data-lucide="plus"></i>Detaylı Not</button>
        </div>
      </div>

      ${pinned.length ? `
        <div class="mb-4">
          <div class="flex items-center gap-2 mb-3 text-cyan" style="font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">
            <i data-lucide="pin" style="width:14px;height:14px;"></i> Sabitlenmiş Notlar (${pinned.length})
          </div>
          <div class="notes-grid">${pinned.map(renderNoteCard).join('')}</div>
        </div>
      ` : ''}

      <div>
        ${pinned.length && others.length ? '<div class="text-muted mb-3" style="font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Diğer Notlar</div>' : ''}
        ${others.length ? `<div class="notes-grid">${others.map(renderNoteCard).join('')}</div>` : (!pinned.length ? '<div class="card empty-state"><i data-lucide="sticky-note"></i><p>Arama kriterine uygun not bulunamadı.</p></div>' : '')}
      </div>
    `;

    // Quick add
    document.getElementById('quickNoteForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = document.getElementById('qnTitle').value.trim();
      const content = document.getElementById('qnContent').value.trim();
      const category = document.getElementById('qnCat').value.trim() || 'Genel';
      const tagsArr = document.getElementById('qnTags').value.split(',').map((s) => s.trim().replace(/^#/, '')).filter(Boolean);
      if (!title || !content) return;
      await NexusDB.add('notes', { title, content, category, tags: tagsArr, pinned: false, color: '#06b6d4' });
      app.toast('Not kaydedildi.', 'success');
      app.rerenderCurrent();
    });

    document.getElementById('noteSearchInput')?.addEventListener('input', (e) => {
      search = e.target.value;
      clearTimeout(container._ntTimer);
      container._ntTimer = setTimeout(() => app.rerenderCurrent(), 180);
    });
    document.getElementById('noteCatSel')?.addEventListener('change', (e) => { catFilter = e.target.value; app.rerenderCurrent(); });
    document.getElementById('noteTagSel')?.addEventListener('change', (e) => { tagFilter = e.target.value; app.rerenderCurrent(); });
    document.getElementById('addNoteModalBtn')?.addEventListener('click', () => openNoteModal());
    document.getElementById('notesCsvBtn')?.addEventListener('click', async () => {
      const c = await NexusDB.downloadCSV('notes', 'nexus-notlar.csv');
      app.toast(`${c} not CSV olarak indirildi.`, 'success');
    });

    container.querySelectorAll('[data-filter-tag]').forEach((el) => {
      el.onclick = () => { tagFilter = el.dataset.filterTag; app.rerenderCurrent(); };
    });
    container.querySelectorAll('[data-note-pin]').forEach((b) => {
      b.onclick = async () => {
        const n = await NexusDB.get('notes', b.dataset.notePin);
        if (n) await NexusDB.update('notes', { ...n, pinned: !n.pinned });
        app.rerenderCurrent();
      };
    });
    container.querySelectorAll('[data-note-copy]').forEach((b) => {
      b.onclick = async () => {
        const n = await NexusDB.get('notes', b.dataset.noteCopy);
        if (!n) return;
        try {
          await navigator.clipboard.writeText(`${n.title}\n\n${n.content}`);
          app.toast('Not panoya kopyalandı.', 'success');
        } catch {
          app.toast('Kopyalama desteklenmedi.', 'warning');
        }
      };
    });
    container.querySelectorAll('[data-note-edit]').forEach((b) => {
      b.onclick = async () => {
        const n = await NexusDB.get('notes', b.dataset.noteEdit);
        if (n) openNoteModal(n);
      };
    });
    container.querySelectorAll('[data-note-del]').forEach((b) => {
      b.onclick = async () => {
        const ok = await app.confirmDialog({ title: 'Notu Sil', message: 'Bu not kalıcı olarak silinecek.', confirmText: 'Sil' });
        if (!ok) return;
        await NexusDB.remove('notes', b.dataset.noteDel);
        app.toast('Not silindi.', 'info');
        app.rerenderCurrent();
      };
    });
  }

  function openNoteModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Notu Düzenle' : 'Yeni Not',
      bodyHtml: `
        <form id="noteForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Başlık *</label>
            <input class="input" name="title" value="${app.esc(existing?.title || '')}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Kategori</label>
            <input class="input" name="category" value="${app.esc(existing?.category || 'Kişisel')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Vurgu Rengi</label>
            <input class="input" type="color" name="color" value="${app.esc(existing?.color || '#06b6d4')}" style="height:42px;padding:4px;" />
          </div>
          <div class="form-group full">
            <label class="form-label">Etiketler (virgülle ayırın)</label>
            <input class="input" name="tags" value="${app.esc((existing?.tags || []).join(', '))}" placeholder="hedef, proje, önemli" />
          </div>
          <div class="form-group full">
            <label class="form-label">İçerik *</label>
            <textarea class="textarea" name="content" style="min-height:130px;" required>${app.esc(existing?.content || '')}</textarea>
          </div>
          <div class="form-group full">
            <label class="flex items-center gap-2" style="cursor:pointer;">
              <input type="checkbox" name="pinned" ${existing?.pinned ? 'checked' : ''} />
              <span>Üste sabitle</span>
            </label>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="noteForm">${isEdit ? 'Güncelle' : 'Kaydet'}</button>`,
      onOpen: (el) => {
        el.querySelector('#noteForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            title: fd.get('title').toString().trim(),
            category: fd.get('category').toString().trim() || 'Genel',
            color: fd.get('color').toString(),
            tags: fd.get('tags').toString().split(',').map((s) => s.trim().replace(/^#/, '')).filter(Boolean),
            content: fd.get('content').toString().trim(),
            pinned: fd.get('pinned') === 'on'
          };
          if (!payload.title || !payload.content) return;
          if (isEdit) await NexusDB.update('notes', { ...existing, ...payload });
          else await NexusDB.add('notes', payload);
          app.closeModal();
          app.toast(isEdit ? 'Not güncellendi.' : 'Not eklendi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  global.NotesModule = { render, openNoteModal };
})(window);
