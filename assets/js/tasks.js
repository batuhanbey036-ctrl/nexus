/**
 * NEXUS – Tasks & Agenda Module (tasks.js)
 */
(function (global) {
  'use strict';

  let filterTab = 'today';
  let prioFilter = 'all';
  let search = '';

  async function render(container) {
    const app = global.NexusApp;
    const today = NexusDateUtil.isoDateOffset(0);
    const tasks = await NexusDB.list('tasks');

    const total = tasks.length;
    const done = tasks.filter((t) => t.completed).length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    const filtered = tasks
      .filter((t) => {
        if (filterTab === 'today') return !t.completed && (!t.dueDate || t.dueDate <= today);
        if (filterTab === 'upcoming') return !t.completed && t.dueDate > today;
        if (filterTab === 'recurring') return t.recurrence && t.recurrence !== 'none';
        if (filterTab === 'done') return t.completed;
        return true;
      })
      .filter((t) => prioFilter === 'all' || t.priority === prioFilter)
      .filter((t) => !search || `${t.title} ${t.description || ''} ${t.category || ''}`.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99'));

    container.innerHTML = `
      <div class="card mb-4">
        <div class="flex items-center justify-between gap-3 flex-wrap mb-3">
          <div>
            <h3 class="card-title"><i data-lucide="target"></i>Genel Tamamlanma Oranı</h3>
            <p class="card-subtitle">${done} / ${total} görev tamamlandı</p>
          </div>
          <span class="badge cyan" style="font-size:13px;">%${pct}</span>
        </div>
        <div class="progress"><div class="progress-bar" style="width:${pct}%;"></div></div>
      </div>

      <div class="module-toolbar">
        <div class="tab-bar">
          <button class="tab-btn ${filterTab === 'today' ? 'active' : ''}" data-ttab="today">Bugün</button>
          <button class="tab-btn ${filterTab === 'upcoming' ? 'active' : ''}" data-ttab="upcoming">Yaklaşan</button>
          <button class="tab-btn ${filterTab === 'recurring' ? 'active' : ''}" data-ttab="recurring">Tekrarlanan</button>
          <button class="tab-btn ${filterTab === 'done' ? 'active' : ''}" data-ttab="done">Tamamlanan</button>
          <button class="tab-btn ${filterTab === 'all' ? 'active' : ''}" data-ttab="all">Tümü</button>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-sm" type="button" id="taskCsvBtn"><i data-lucide="download"></i>CSV</button>
          <button class="btn btn-primary btn-sm" type="button" id="addTaskBtn"><i data-lucide="plus"></i>Yeni Görev</button>
        </div>
      </div>

      <div class="card">
        <div class="filter-row">
          <div class="search-box">
            <i data-lucide="search"></i>
            <input class="input" id="taskSearchInput" placeholder="Görev ara..." value="${app.esc(search)}" />
          </div>
          <select class="select" id="taskPrioSel" style="width:160px;">
            <option value="all" ${prioFilter === 'all' ? 'selected' : ''}>Tüm Öncelikler</option>
            <option value="high" ${prioFilter === 'high' ? 'selected' : ''}>Yüksek</option>
            <option value="medium" ${prioFilter === 'medium' ? 'selected' : ''}>Orta</option>
            <option value="low" ${prioFilter === 'low' ? 'selected' : ''}>Düşük</option>
          </select>
        </div>

        <form class="inline-add-bar mb-4" id="quickTaskAddForm">
          <input class="input" id="quickTaskAddInput" placeholder="Hızlı görev yaz ve Enter'a bas..." required />
          <button class="btn btn-primary btn-sm" type="submit"><i data-lucide="plus"></i>Ekle</button>
        </form>

        <div class="list-stack" id="taskListWrap">
          ${filtered.length ? filtered.map((t) => {
            const pm = app.priorityMeta(t.priority);
            const overdue = !t.completed && t.dueDate && t.dueDate < today;
            return `
              <div class="list-item ${t.completed ? 'completed' : ''}">
                <button class="check-circle ${t.completed ? 'checked' : ''}" type="button" data-toggle="${app.esc(t.id)}">
                  <i data-lucide="check"></i>
                </button>
                <div class="item-body">
                  <div class="item-title">${app.esc(t.title)}</div>
                  <div class="item-meta">
                    <span class="${overdue ? 'text-rose' : ''}">${t.dueDate === today ? 'Bugün' : app.formatShortDateTR(t.dueDate)} ${app.esc(t.dueTime || '')}</span>
                    <span>• ${app.esc(t.category || 'Genel')}</span>
                    ${t.recurrence && t.recurrence !== 'none' ? `<span class="badge blue"><i data-lucide="repeat" style="width:10px;height:10px;"></i>${app.recurrenceLabel(t.recurrence)}</span>` : ''}
                    ${t.description ? `<span>• ${app.esc(t.description)}</span>` : ''}
                  </div>
                </div>
                <span class="badge ${pm.cls}">${pm.label}</span>
                <div class="item-actions">
                  <button class="icon-btn sm" type="button" data-edit="${app.esc(t.id)}" title="Düzenle"><i data-lucide="pencil"></i></button>
                  <button class="icon-btn sm" type="button" data-del="${app.esc(t.id)}" title="Sil"><i data-lucide="trash-2"></i></button>
                </div>
              </div>
            `;
          }).join('') : '<div class="empty-state"><i data-lucide="check-circle-2"></i><p>Bu görünümde görev bulunmuyor.</p></div>'}
        </div>
      </div>
    `;

    container.querySelectorAll('[data-ttab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filterTab = btn.dataset.ttab;
        app.rerenderCurrent();
      });
    });

    document.getElementById('taskSearchInput')?.addEventListener('input', (e) => {
      search = e.target.value;
      clearTimeout(container._sTimer);
      container._sTimer = setTimeout(() => app.rerenderCurrent(), 180);
    });

    document.getElementById('taskPrioSel')?.addEventListener('change', (e) => {
      prioFilter = e.target.value;
      app.rerenderCurrent();
    });

    document.getElementById('taskCsvBtn')?.addEventListener('click', async () => {
      const c = await NexusDB.downloadCSV('tasks', 'nexus-gorevler.csv');
      app.toast(`${c} görev CSV olarak indirildi.`, 'success');
    });

    document.getElementById('addTaskBtn')?.addEventListener('click', () => openTaskModal());

    document.getElementById('quickTaskAddForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = document.getElementById('quickTaskAddInput').value.trim();
      if (!title) return;
      await NexusDB.add('tasks', {
        title,
        description: '',
        dueDate: today,
        dueTime: '',
        priority: 'medium',
        category: 'Genel',
        recurrence: filterTab === 'recurring' ? 'weekly' : 'none',
        completed: false
      });
      app.toast('Görev eklendi.', 'success');
      app.rerenderCurrent();
    });

    container.querySelectorAll('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const task = await NexusDB.get('tasks', btn.dataset.toggle);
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
          app.toast(`Tekrarlanan görev tamamlandı. Sonraki (${app.recurrenceLabel(task.recurrence)}) otomatik oluşturuldu.`, 'success');
        }
        app.rerenderCurrent();
      });
    });

    container.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const t = await NexusDB.get('tasks', btn.dataset.edit);
        if (t) openTaskModal(t);
      });
    });

    container.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await app.confirmDialog({ title: 'Görevi Sil', message: 'Bu görevi silmek istediğinize emin misiniz?', confirmText: 'Sil' });
        if (!ok) return;
        await NexusDB.remove('tasks', btn.dataset.del);
        app.toast('Görev silindi.', 'info');
        app.rerenderCurrent();
      });
    });
  }

  function openTaskModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Görevi Düzenle' : 'Yeni Görev',
      bodyHtml: `
        <form id="taskForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Görev Başlığı *</label>
            <input class="input" name="title" value="${app.esc(existing?.title || '')}" placeholder="Yapılacak işi yazın..." required />
          </div>
          <div class="form-group full">
            <label class="form-label">Açıklama</label>
            <textarea class="textarea" name="description" style="min-height:70px;">${app.esc(existing?.description || '')}</textarea>
          </div>
          <div class="form-group">
            <label class="form-label">Tarih</label>
            <input class="input" type="date" name="dueDate" value="${app.esc(existing?.dueDate || NexusDateUtil.isoDateOffset(0))}" />
          </div>
          <div class="form-group">
            <label class="form-label">Saat</label>
            <input class="input" type="time" name="dueTime" value="${app.esc(existing?.dueTime || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Öncelik</label>
            <select class="select" name="priority">
              <option value="high" ${existing?.priority === 'high' ? 'selected' : ''}>Yüksek</option>
              <option value="medium" ${!existing || existing?.priority === 'medium' ? 'selected' : ''}>Orta</option>
              <option value="low" ${existing?.priority === 'low' ? 'selected' : ''}>Düşük</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Tekrar</label>
            <select class="select" name="recurrence">
              <option value="none" ${!existing || existing?.recurrence === 'none' ? 'selected' : ''}>Tek Sefer</option>
              <option value="daily" ${existing?.recurrence === 'daily' ? 'selected' : ''}>Günlük</option>
              <option value="weekly" ${existing?.recurrence === 'weekly' ? 'selected' : ''}>Haftalık</option>
              <option value="monthly" ${existing?.recurrence === 'monthly' ? 'selected' : ''}>Aylık</option>
            </select>
          </div>
          <div class="form-group full">
            <label class="form-label">Kategori</label>
            <select class="select" name="category">
              ${['Genel', 'İş', 'Kişisel', 'Finans', 'Ev', 'Araç', 'Sağlık', 'Eğitim'].map((c) => `<option ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="taskForm">${isEdit ? 'Güncelle' : 'Kaydet'}</button>`,
      onOpen: (el) => {
        el.querySelector('#taskForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            title: fd.get('title').toString().trim(),
            description: fd.get('description').toString().trim(),
            dueDate: fd.get('dueDate').toString(),
            dueTime: fd.get('dueTime').toString(),
            priority: fd.get('priority').toString(),
            recurrence: fd.get('recurrence').toString(),
            category: fd.get('category').toString(),
            completed: existing ? Boolean(existing.completed) : false
          };
          if (!payload.title) return;
          if (isEdit) await NexusDB.update('tasks', { ...existing, ...payload });
          else await NexusDB.add('tasks', payload);
          app.closeModal();
          app.toast(isEdit ? 'Görev güncellendi.' : 'Görev eklendi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  global.TasksModule = { render, openTaskModal };
})(window);
