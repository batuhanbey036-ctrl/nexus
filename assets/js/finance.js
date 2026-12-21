/**
 * NEXUS – Finance Module (finance.js)
 * Gelir/gider, kategoriler, ödeme yöntemleri, bütçe, borç/alacak, birikim hedefleri, grafikler ve raporlar.
 */
(function (global) {
  'use strict';

  const PAYMENT_METHODS = ['Kredi Kartı', 'Banka Kartı', 'Banka Transferi', 'Nakit', 'Otomatik Ödeme', 'Sanal Kart'];
  let activeTab = 'overview';
  let selectedMonth = '';
  let txSearch = '';
  let txTypeFilter = 'all';
  let txCatFilter = 'all';

  async function render(container) {
    const app = global.NexusApp;
    if (!selectedMonth) selectedMonth = app.currentMonthKey();

    const [transactions, categories, budgets, debts, savingsGoals] = await Promise.all([
      NexusDB.list('transactions'),
      NexusDB.list('categories'),
      NexusDB.list('budgets'),
      NexusDB.list('debts'),
      NexusDB.list('savingsGoals')
    ]);

    const monthTx = transactions
      .filter((t) => app.getMonthKey(t.date) === selectedMonth)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0);
    const expense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0);
    const net = income - expense;
    const totalBudget = budgets.reduce((s, b) => s + Number(b.limit || 0), 0);
    const totalSavings = savingsGoals.reduce((s, g) => s + Number(g.currentAmount || 0), 0);
    const totalReceivable = debts.filter((d) => d.type === 'receivable' && d.status !== 'settled').reduce((s, d) => s + (Number(d.amount) - Number(d.paidAmount || 0)), 0);
    const totalPayable = debts.filter((d) => d.type === 'payable' && d.status !== 'settled').reduce((s, d) => s + (Number(d.amount) - Number(d.paidAmount || 0)), 0);

    container.innerHTML = `
      <div class="module-toolbar">
        <div class="tab-bar" role="tablist">
          <button class="tab-btn ${activeTab === 'overview' ? 'active' : ''}" data-ftab="overview"><i data-lucide="bar-chart-3"></i>Özet</button>
          <button class="tab-btn ${activeTab === 'transactions' ? 'active' : ''}" data-ftab="transactions"><i data-lucide="list"></i>İşlemler</button>
          <button class="tab-btn ${activeTab === 'budgets' ? 'active' : ''}" data-ftab="budgets"><i data-lucide="target"></i>Bütçe</button>
          <button class="tab-btn ${activeTab === 'debts' ? 'active' : ''}" data-ftab="debts"><i data-lucide="handshake"></i>Borç / Alacak</button>
          <button class="tab-btn ${activeTab === 'savings' ? 'active' : ''}" data-ftab="savings"><i data-lucide="piggy-bank"></i>Birikim</button>
          <button class="tab-btn ${activeTab === 'reports' ? 'active' : ''}" data-ftab="reports"><i data-lucide="tags"></i>Kategoriler &amp; Rapor</button>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <input class="input" type="month" id="finMonthPicker" value="${selectedMonth}" style="width:165px;padding:7px 11px;" />
          <button class="btn btn-sm" type="button" id="finExportCsvBtn"><i data-lucide="download"></i>CSV</button>
          <button class="btn btn-primary btn-sm" type="button" id="finAddTxBtn"><i data-lucide="plus"></i>İşlem Ekle</button>
        </div>
      </div>

      <div id="finTabBody"></div>
    `;

    container.querySelectorAll('[data-ftab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.ftab;
        app.rerenderCurrent();
      });
    });

    document.getElementById('finMonthPicker')?.addEventListener('change', (e) => {
      if (e.target.value) {
        selectedMonth = e.target.value;
        app.rerenderCurrent();
      }
    });

    document.getElementById('finExportCsvBtn')?.addEventListener('click', async () => {
      const count = await NexusDB.downloadCSV('transactions', `nexus-finans-${selectedMonth}.csv`);
      app.toast(`${count} finans kaydı CSV olarak indirildi.`, 'success');
    });

    document.getElementById('finAddTxBtn')?.addEventListener('click', () => openTransactionModal());

    const body = document.getElementById('finTabBody');
    if (activeTab === 'overview') {
      renderOverview(body, { transactions, monthTx, categories, income, expense, net, totalBudget, totalSavings, totalReceivable, totalPayable });
    } else if (activeTab === 'transactions') {
      renderTransactions(body, { monthTx, categories });
    } else if (activeTab === 'budgets') {
      renderBudgets(body, { budgets, monthTx, categories });
    } else if (activeTab === 'debts') {
      renderDebts(body, { debts });
    } else if (activeTab === 'savings') {
      renderSavings(body, { savingsGoals });
    } else if (activeTab === 'reports') {
      renderReports(body, { monthTx, transactions, categories, income, expense, net });
    }
  }

  /* ---------------- Özet Sekmesi ---------------- */
  function renderOverview(body, ctx) {
    const app = global.NexusApp;
    const rate = ctx.income > 0 ? Math.round((ctx.net / ctx.income) * 100) : 0;

    body.innerHTML = `
      <div class="grid-4 mb-4">
        <div class="card kpi-card">
          <div class="kpi-top"><span>Aylık Gelir</span><div class="kpi-icon emerald"><i data-lucide="arrow-down-left"></i></div></div>
          <div class="kpi-value text-emerald">${app.formatMoney(ctx.income)}</div>
          <div class="kpi-foot">${app.monthLabel(selectedMonth)}</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Aylık Gider</span><div class="kpi-icon rose"><i data-lucide="arrow-up-right"></i></div></div>
          <div class="kpi-value text-rose">${app.formatMoney(ctx.expense)}</div>
          <div class="kpi-foot">Bütçe: ${app.formatMoney(ctx.totalBudget)}</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Net Bakiye</span><div class="kpi-icon"><i data-lucide="wallet"></i></div></div>
          <div class="kpi-value ${ctx.net >= 0 ? 'text-cyan' : 'text-rose'}">${app.formatMoney(ctx.net)}</div>
          <div class="kpi-foot">Tasarruf oranı: %${rate}</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Toplam Birikim</span><div class="kpi-icon violet"><i data-lucide="piggy-bank"></i></div></div>
          <div class="kpi-value text-violet">${app.formatMoney(ctx.totalSavings)}</div>
          <div class="kpi-foot">Alacak: ${app.formatMoney(ctx.totalReceivable)} • Borç: ${app.formatMoney(ctx.totalPayable)}</div>
        </div>
      </div>

      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="bar-chart-2"></i>Son 6 Ay Gelir / Gider Trendi</h3>
          </div>
          <div class="chart-box"><canvas id="finTrendChart"></canvas></div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="pie-chart"></i>Harcama Dağılımı (${app.monthLabel(selectedMonth)})</h3>
          </div>
          <div class="chart-box"><canvas id="finCatChart"></canvas></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="history"></i>Bu Ayın Son İşlemleri</h3>
          <button class="btn btn-sm" type="button" id="gotoAllTxBtn">Tüm İşlemler</button>
        </div>
        ${ctx.monthTx.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Tarih</th><th>Başlık</th><th>Kategori</th><th>Ödeme</th><th style="text-align:right;">Tutar</th></tr>
              </thead>
              <tbody>
                ${ctx.monthTx.slice(0, 7).map((t) => `
                  <tr>
                    <td class="mono">${app.formatShortDateTR(t.date)}</td>
                    <td><strong>${app.esc(t.title)}</strong></td>
                    <td><span class="badge">${app.esc(t.category)}</span></td>
                    <td class="text-muted">${app.esc(t.paymentMethod || '—')}</td>
                    <td style="text-align:right;font-weight:700;" class="tabular ${t.type === 'income' ? 'text-emerald' : 'text-rose'}">
                      ${t.type === 'income' ? '+' : '-'}${app.formatMoney(t.amount)}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="empty-state"><p>Bu ay için henüz işlem yok.</p></div>'}
      </div>
    `;

    document.getElementById('gotoAllTxBtn')?.addEventListener('click', () => {
      activeTab = 'transactions';
      app.rerenderCurrent();
    });

    // Trend Chart
    const trendLabels = [];
    const trendInc = [];
    const trendExp = [];
    for (let i = 5; i >= 0; i--) {
      const ym = NexusDateUtil.isoMonthOffset(-i, 1).slice(0, 7);
      const [, m] = ym.split('-').map(Number);
      trendLabels.push(app.TR_MONTHS_SHORT[m - 1]);
      const rows = ctx.transactions.filter((t) => app.getMonthKey(t.date) === ym);
      trendInc.push(rows.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0));
      trendExp.push(rows.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0));
    }

    app.createChart('finTrend', document.getElementById('finTrendChart'), {
      type: 'bar',
      data: {
        labels: trendLabels,
        datasets: [
          { label: 'Gelir', data: trendInc, backgroundColor: 'rgba(16, 185, 129, 0.75)', borderRadius: 8, maxBarThickness: 28 },
          { label: 'Gider', data: trendExp, backgroundColor: 'rgba(244, 63, 94, 0.72)', borderRadius: 8, maxBarThickness: 28 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#cbd5e1' } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
          y: { grid: { color: 'rgba(148,163,184,0.09)' }, ticks: { color: '#94a3b8' } }
        }
      }
    });

    // Expense Doughnut
    const expByCat = {};
    ctx.monthTx.filter((t) => t.type === 'expense').forEach((t) => {
      expByCat[t.category || 'Diğer'] = (expByCat[t.category || 'Diğer'] || 0) + Number(t.amount || 0);
    });
    const catKeys = Object.keys(expByCat);
    const catPalette = ['#06b6d4', '#3b82f6', '#8b5cf6', '#f43f5e', '#f59e0b', '#10b981', '#ec4899', '#14b8a6'];
    const catColors = catKeys.map((k, idx) => {
      const found = ctx.categories.find((c) => c.name === k);
      return found?.color || catPalette[idx % catPalette.length];
    });

    app.createChart('finCat', document.getElementById('finCatChart'), {
      type: 'doughnut',
      data: {
        labels: catKeys.length ? catKeys : ['Gider yok'],
        datasets: [{
          data: catKeys.length ? catKeys.map((k) => expByCat[k]) : [1],
          backgroundColor: catKeys.length ? catColors : ['rgba(148,163,184,0.2)'],
          borderColor: '#090e1a',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: { position: 'bottom', labels: { color: '#cbd5e1', padding: 12, boxWidth: 11 } }
        }
      }
    });
  }

  /* ---------------- İşlemler Sekmesi ---------------- */
  function renderTransactions(body, { monthTx, categories }) {
    const app = global.NexusApp;
    const filtered = monthTx.filter((t) => {
      if (txTypeFilter !== 'all' && t.type !== txTypeFilter) return false;
      if (txCatFilter !== 'all' && t.category !== txCatFilter) return false;
      if (txSearch && !`${t.title} ${t.category} ${t.note || ''} ${t.paymentMethod || ''}`.toLowerCase().includes(txSearch.toLowerCase())) return false;
      return true;
    });

    const catOptions = Array.from(new Set(categories.map((c) => c.name).concat(monthTx.map((t) => t.category)).filter(Boolean)));

    body.innerHTML = `
      <div class="card">
        <div class="filter-row">
          <div class="search-box">
            <i data-lucide="search"></i>
            <input class="input" id="txSearchInput" placeholder="İşlem, kategori veya not ara..." value="${app.esc(txSearch)}" />
          </div>
          <select class="select" id="txTypeSel" style="width:150px;">
            <option value="all" ${txTypeFilter === 'all' ? 'selected' : ''}>Tüm Türler</option>
            <option value="income" ${txTypeFilter === 'income' ? 'selected' : ''}>Gelir</option>
            <option value="expense" ${txTypeFilter === 'expense' ? 'selected' : ''}>Gider</option>
          </select>
          <select class="select" id="txCatSel" style="width:180px;">
            <option value="all" ${txCatFilter === 'all' ? 'selected' : ''}>Tüm Kategoriler</option>
            ${catOptions.map((c) => `<option value="${app.esc(c)}" ${txCatFilter === c ? 'selected' : ''}>${app.esc(c)}</option>`).join('')}
          </select>
        </div>

        ${filtered.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Tarih</th><th>Başlık</th><th>Tür</th><th>Kategori</th><th>Ödeme Yöntemi</th><th style="text-align:right;">Tutar</th><th style="text-align:right;">İşlem</th></tr>
              </thead>
              <tbody>
                ${filtered.map((t) => `
                  <tr>
                    <td class="mono">${app.formatShortDateTR(t.date)}</td>
                    <td>
                      <strong>${app.esc(t.title)}</strong>
                      ${t.note ? `<div class="text-muted" style="font-size:11.5px;">${app.esc(t.note)}</div>` : ''}
                    </td>
                    <td><span class="badge ${t.type === 'income' ? 'emerald' : 'rose'}">${t.type === 'income' ? 'Gelir' : 'Gider'}</span></td>
                    <td><span class="badge">${app.esc(t.category)}</span></td>
                    <td class="text-muted">${app.esc(t.paymentMethod || '—')}</td>
                    <td style="text-align:right;font-weight:700;" class="tabular ${t.type === 'income' ? 'text-emerald' : 'text-rose'}">${t.type === 'income' ? '+' : '-'}${app.formatMoney(t.amount)}</td>
                    <td style="text-align:right;">
                      <div class="item-actions" style="justify-content:flex-end;">
                        <button class="icon-btn sm" type="button" data-edit-tx="${app.esc(t.id)}" title="Düzenle"><i data-lucide="pencil"></i></button>
                        <button class="icon-btn sm" type="button" data-del-tx="${app.esc(t.id)}" title="Sil"><i data-lucide="trash-2"></i></button>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="empty-state"><i data-lucide="receipt"></i><p>Filtreye uygun işlem bulunamadı.</p></div>'}
      </div>
    `;

    document.getElementById('txSearchInput')?.addEventListener('input', (e) => {
      txSearch = e.target.value;
      renderTransactions(body, { monthTx, categories });
      app.refreshIcons(body);
    });
    document.getElementById('txTypeSel')?.addEventListener('change', (e) => {
      txTypeFilter = e.target.value;
      renderTransactions(body, { monthTx, categories });
      app.refreshIcons(body);
    });
    document.getElementById('txCatSel')?.addEventListener('change', (e) => {
      txCatFilter = e.target.value;
      renderTransactions(body, { monthTx, categories });
      app.refreshIcons(body);
    });

    body.querySelectorAll('[data-edit-tx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tx = await NexusDB.get('transactions', btn.dataset.editTx);
        if (tx) openTransactionModal(tx);
      });
    });
    body.querySelectorAll('[data-del-tx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await app.confirmDialog({ title: 'İşlemi Sil', message: 'Bu finans kaydını kalıcı olarak silmek istiyor musunuz?', confirmText: 'Sil' });
        if (!ok) return;
        await NexusDB.remove('transactions', btn.dataset.delTx);
        app.toast('İşlem silindi.', 'info');
        app.rerenderCurrent();
      });
    });
  }

  /* ---------------- Bütçe Sekmesi ---------------- */
  function renderBudgets(body, { budgets, monthTx, categories }) {
    const app = global.NexusApp;
    const spentMap = {};
    monthTx.filter((t) => t.type === 'expense').forEach((t) => {
      spentMap[t.category] = (spentMap[t.category] || 0) + Number(t.amount || 0);
    });

    body.innerHTML = `
      <div class="module-toolbar">
        <span class="badge cyan">${app.monthLabel(selectedMonth)} Bütçe Takibi</span>
        <button class="btn btn-primary btn-sm" type="button" id="addBudgetBtn"><i data-lucide="plus"></i>Bütçe Limiti Ekle</button>
      </div>
      <div class="grid-2">
        ${budgets.length ? budgets.map((b) => {
          const spent = spentMap[b.category] || 0;
          const limit = Number(b.limit) || 1;
          const pct = Math.min(100, Math.round((spent / limit) * 100));
          const over = spent > limit;
          const cls = over ? 'rose' : pct >= 80 ? 'amber' : 'emerald';
          return `
            <div class="card">
              <div class="card-header" style="margin-bottom:10px;">
                <div>
                  <h3 class="card-title">${app.esc(b.category)}</h3>
                  <p class="card-subtitle tabular">${app.formatMoney(spent)} / ${app.formatMoney(limit)}</p>
                </div>
                <div class="flex items-center gap-2">
                  <span class="badge ${cls}">%${Math.round((spent / limit) * 100)}</span>
                  <button class="icon-btn sm" type="button" data-edit-bud="${app.esc(b.id)}"><i data-lucide="pencil"></i></button>
                  <button class="icon-btn sm" type="button" data-del-bud="${app.esc(b.id)}"><i data-lucide="trash-2"></i></button>
                </div>
              </div>
              <div class="progress"><div class="progress-bar ${cls}" style="width:${pct}%;"></div></div>
              <div class="mt-2" style="font-size:12px;color:var(--text-muted);">
                ${over ? `<span class="text-rose">Limit ${app.formatMoney(spent - limit)} aşıldı!</span>` : `Kalan: <strong class="text-emerald">${app.formatMoney(limit - spent)}</strong>`}
              </div>
            </div>
          `;
        }).join('') : '<div class="card empty-state"><p>Henüz bütçe limiti eklenmedi.</p></div>'}
      </div>
    `;

    document.getElementById('addBudgetBtn')?.addEventListener('click', () => openBudgetModal(null, categories));
    body.querySelectorAll('[data-edit-bud]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const b = await NexusDB.get('budgets', btn.dataset.editBud);
        if (b) openBudgetModal(b, categories);
      });
    });
    body.querySelectorAll('[data-del-bud]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await NexusDB.remove('budgets', btn.dataset.delBud);
        app.toast('Bütçe limiti silindi.', 'info');
        app.rerenderCurrent();
      });
    });
  }

  /* ---------------- Borç / Alacak Sekmesi ---------------- */
  function renderDebts(body, { debts }) {
    const app = global.NexusApp;
    const recTotal = debts.filter((d) => d.type === 'receivable' && d.status !== 'settled').reduce((s, d) => s + (Number(d.amount) - Number(d.paidAmount || 0)), 0);
    const payTotal = debts.filter((d) => d.type === 'payable' && d.status !== 'settled').reduce((s, d) => s + (Number(d.amount) - Number(d.paidAmount || 0)), 0);

    body.innerHTML = `
      <div class="grid-3 mb-4">
        <div class="card kpi-card">
          <div class="kpi-top"><span>Toplam Alacak</span><div class="kpi-icon emerald"><i data-lucide="arrow-down-left"></i></div></div>
          <div class="kpi-value text-emerald">${app.formatMoney(recTotal)}</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Toplam Borç</span><div class="kpi-icon rose"><i data-lucide="arrow-up-right"></i></div></div>
          <div class="kpi-value text-rose">${app.formatMoney(payTotal)}</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Net Durum</span><div class="kpi-icon"><i data-lucide="scale"></i></div></div>
          <div class="kpi-value ${recTotal - payTotal >= 0 ? 'text-cyan' : 'text-rose'}">${app.formatMoney(recTotal - payTotal)}</div>
        </div>
      </div>

      <div class="module-toolbar">
        <span class="badge blue">${debts.length} Kayıt</span>
        <button class="btn btn-primary btn-sm" type="button" id="addDebtBtn"><i data-lucide="plus"></i>Borç / Alacak Ekle</button>
      </div>

      <div class="list-stack">
        ${debts.length ? debts.map((d) => {
          const rem = Math.max(0, Number(d.amount) - Number(d.paidAmount || 0));
          const pct = Math.min(100, Math.round(((Number(d.paidAmount || 0)) / (Number(d.amount) || 1)) * 100));
          const settled = d.status === 'settled' || rem <= 0;
          return `
            <div class="card">
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div class="flex items-center gap-2 mb-2">
                    <span class="badge ${d.type === 'receivable' ? 'emerald' : 'rose'}">${d.type === 'receivable' ? 'Alacak' : 'Borç'}</span>
                    ${settled ? '<span class="badge cyan">Kapatıldı</span>' : ''}
                    <strong>${app.esc(d.person)}</strong>
                  </div>
                  <div style="font-size:13.5px;color:var(--text-secondary);">${app.esc(d.title || '')}</div>
                  <div class="text-muted" style="font-size:12px;margin-top:4px;">Vade: ${app.formatDateTR(d.dueDate)} • Ödenen: ${app.formatMoney(d.paidAmount || 0)} / ${app.formatMoney(d.amount)}</div>
                </div>
                <div class="flex items-center gap-2">
                  <div class="tabular" style="font-size:19px;font-weight:700;margin-right:8px;">
                    <span class="${settled ? 'text-muted' : d.type === 'receivable' ? 'text-emerald' : 'text-rose'}">${app.formatMoney(rem)}</span>
                  </div>
                  ${!settled ? `<button class="btn btn-success btn-sm" type="button" data-pay-debt="${app.esc(d.id)}">Ödeme İşle</button>` : ''}
                  <button class="icon-btn sm" type="button" data-edit-debt="${app.esc(d.id)}"><i data-lucide="pencil"></i></button>
                  <button class="icon-btn sm" type="button" data-del-debt="${app.esc(d.id)}"><i data-lucide="trash-2"></i></button>
                </div>
              </div>
              <div class="progress mt-3"><div class="progress-bar ${settled ? 'emerald' : ''}" style="width:${pct}%;"></div></div>
            </div>
          `;
        }).join('') : '<div class="card empty-state"><p>Borç veya alacak kaydı bulunmuyor.</p></div>'}
      </div>
    `;

    document.getElementById('addDebtBtn')?.addEventListener('click', () => openDebtModal());
    body.querySelectorAll('[data-edit-debt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const d = await NexusDB.get('debts', btn.dataset.editDebt);
        if (d) openDebtModal(d);
      });
    });
    body.querySelectorAll('[data-del-debt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await NexusDB.remove('debts', btn.dataset.delDebt);
        app.toast('Kayıt silindi.', 'info');
        app.rerenderCurrent();
      });
    });
    body.querySelectorAll('[data-pay-debt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const d = await NexusDB.get('debts', btn.dataset.payDebt);
        if (!d) return;
        const rem = Math.max(0, Number(d.amount) - Number(d.paidAmount || 0));
        app.openModal({
          title: 'Ödeme İşle',
          bodyHtml: `
            <form id="debtPayForm" class="form-group">
              <label class="form-label">Kalan tutar: ${app.formatMoney(rem)}</label>
              <input class="input" type="number" step="0.01" min="1" max="${rem}" name="pay" value="${rem}" required />
            </form>
          `,
          footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="debtPayForm">Kaydet</button>`,
          onOpen: (el) => {
            el.querySelector('#debtPayForm').onsubmit = async (e) => {
              e.preventDefault();
              const add = Number(new FormData(e.target).get('pay'));
              const nextPaid = Math.min(Number(d.amount), Number(d.paidAmount || 0) + add);
              await NexusDB.update('debts', { ...d, paidAmount: nextPaid, status: nextPaid >= Number(d.amount) ? 'settled' : 'open' });
              app.closeModal();
              app.toast('Ödeme güncellendi.', 'success');
              app.rerenderCurrent();
            };
          }
        });
      });
    });
  }

  /* ---------------- Birikim Hedefleri Sekmesi ---------------- */
  function renderSavings(body, { savingsGoals }) {
    const app = global.NexusApp;
    body.innerHTML = `
      <div class="module-toolbar">
        <span class="badge violet">${savingsGoals.length} Aktif Hedef</span>
        <button class="btn btn-primary btn-sm" type="button" id="addGoalBtn"><i data-lucide="plus"></i>Yeni Hedef</button>
      </div>
      <div class="grid-3">
        ${savingsGoals.length ? savingsGoals.map((g) => {
          const pct = Math.min(100, Math.round((Number(g.currentAmount || 0) / (Number(g.targetAmount) || 1)) * 100));
          const left = Math.max(0, Number(g.targetAmount) - Number(g.currentAmount || 0));
          return `
            <div class="card" style="border-top:3px solid ${app.esc(g.color || '#06b6d4')};">
              <div class="card-header" style="margin-bottom:10px;">
                <div>
                  <h3 class="card-title">${app.esc(g.name)}</h3>
                  <p class="card-subtitle">Hedef tarih: ${app.formatDateTR(g.deadline)}</p>
                </div>
                <span class="badge cyan">%${pct}</span>
              </div>
              <div class="tabular" style="font-size:22px;font-weight:700;margin-bottom:6px;">
                ${app.formatMoney(g.currentAmount || 0)}
                <span class="text-muted" style="font-size:13px;font-weight:500;">/ ${app.formatMoney(g.targetAmount)}</span>
              </div>
              <div class="progress mb-3"><div class="progress-bar" style="width:${pct}%;background:${app.esc(g.color || '#06b6d4')};"></div></div>
              <div class="flex items-center justify-between gap-2">
                <small class="text-muted">${left > 0 ? `Kalan: ${app.formatMoney(left)}` : 'Hedefe ulaşıldı!'}</small>
                <div class="flex gap-2">
                  <button class="btn btn-success btn-sm" type="button" data-dep-goal="${app.esc(g.id)}">+ Ekle</button>
                  <button class="icon-btn sm" type="button" data-edit-goal="${app.esc(g.id)}"><i data-lucide="pencil"></i></button>
                  <button class="icon-btn sm" type="button" data-del-goal="${app.esc(g.id)}"><i data-lucide="trash-2"></i></button>
                </div>
              </div>
            </div>
          `;
        }).join('') : '<div class="card empty-state"><p>Henüz birikim hedefi yok.</p></div>'}
      </div>
    `;

    document.getElementById('addGoalBtn')?.addEventListener('click', () => openGoalModal());
    body.querySelectorAll('[data-edit-goal]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const g = await NexusDB.get('savingsGoals', btn.dataset.editGoal);
        if (g) openGoalModal(g);
      });
    });
    body.querySelectorAll('[data-del-goal]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await NexusDB.remove('savingsGoals', btn.dataset.delGoal);
        app.toast('Hedef silindi.', 'info');
        app.rerenderCurrent();
      });
    });
    body.querySelectorAll('[data-dep-goal]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const g = await NexusDB.get('savingsGoals', btn.dataset.depGoal);
        if (!g) return;
        app.openModal({
          title: `Birikim Ekle – ${g.name}`,
          bodyHtml: `
            <form id="depForm" class="form-group">
              <label class="form-label">Eklenecek Tutar</label>
              <input class="input" type="number" step="0.01" min="1" name="amt" placeholder="2500" required />
            </form>
          `,
          footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="depForm">Ekle</button>`,
          onOpen: (el) => {
            el.querySelector('#depForm').onsubmit = async (e) => {
              e.preventDefault();
              const amt = Number(new FormData(e.target).get('amt'));
              await NexusDB.update('savingsGoals', { ...g, currentAmount: Number(g.currentAmount || 0) + amt });
              app.closeModal();
              app.toast('Birikim tutarı güncellendi.', 'success');
              app.rerenderCurrent();
            };
          }
        });
      });
    });
  }

  /* ---------------- Kategoriler & Aylık Rapor Sekmesi ---------------- */
  function renderReports(body, { monthTx, categories, income, expense, net }) {
    const app = global.NexusApp;
    const pmMap = {};
    monthTx.filter((t) => t.type === 'expense').forEach((t) => {
      const k = t.paymentMethod || 'Diğer';
      pmMap[k] = (pmMap[k] || 0) + Number(t.amount || 0);
    });

    body.innerHTML = `
      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="file-bar-chart"></i>Aylık Rapor – ${app.monthLabel(selectedMonth)}</h3>
          </div>
          <div class="list-stack">
            <div class="list-item"><div class="item-body"><div class="item-title">Toplam Gelir</div></div><strong class="text-emerald tabular">${app.formatMoney(income)}</strong></div>
            <div class="list-item"><div class="item-body"><div class="item-title">Toplam Gider</div></div><strong class="text-rose tabular">${app.formatMoney(expense)}</strong></div>
            <div class="list-item"><div class="item-body"><div class="item-title">Net Tasarruf</div></div><strong class="${net >= 0 ? 'text-cyan' : 'text-rose'} tabular">${app.formatMoney(net)}</strong></div>
            <div class="list-item"><div class="item-body"><div class="item-title">İşlem Sayısı</div></div><strong class="tabular">${monthTx.length} kayıt</strong></div>
          </div>
          <div class="divider"></div>
          <div class="card-title mb-2" style="font-size:13px;"><i data-lucide="credit-card"></i>Ödeme Yöntemi Dağılımı</div>
          <div class="list-stack">
            ${Object.keys(pmMap).length ? Object.entries(pmMap).sort((a, b) => b[1] - a[1]).map(([k, v]) => `
              <div class="flex items-center justify-between" style="font-size:13px;">
                <span class="text-muted">${app.esc(k)}</span>
                <strong class="tabular">${app.formatMoney(v)}</strong>
              </div>
            `).join('') : '<small class="text-muted">Bu ay harcama kaydı yok.</small>'}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="tags"></i>Kategori Yönetimi</h3>
          </div>
          <form class="form-grid mb-3" id="addCatForm">
            <div class="form-group">
              <input class="input" name="name" placeholder="Yeni kategori adı" required />
            </div>
            <div class="form-group flex" style="flex-direction:row;gap:8px;">
              <select class="select" name="type">
                <option value="expense">Gider</option>
                <option value="income">Gelir</option>
              </select>
              <input class="input" type="color" name="color" value="#06b6d4" style="width:52px;padding:4px;" />
              <button class="btn btn-primary btn-sm" type="submit"><i data-lucide="plus"></i></button>
            </div>
          </form>
          <div class="list-stack" style="max-height:290px;overflow-y:auto;">
            ${categories.map((c) => `
              <div class="list-item">
                <span class="color-dot" style="background:${app.esc(c.color || '#06b6d4')};"></span>
                <div class="item-body"><div class="item-title">${app.esc(c.name)}</div></div>
                <span class="badge ${c.type === 'income' ? 'emerald' : 'rose'}">${c.type === 'income' ? 'Gelir' : 'Gider'}</span>
                <button class="icon-btn sm" type="button" data-del-cat="${app.esc(c.id)}"><i data-lucide="trash-2"></i></button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    document.getElementById('addCatForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = fd.get('name').toString().trim();
      if (!name) return;
      await NexusDB.add('categories', {
        name,
        type: fd.get('type').toString(),
        color: fd.get('color').toString(),
        icon: 'tag'
      });
      app.toast('Kategori eklendi.', 'success');
      app.rerenderCurrent();
    });

    body.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await NexusDB.remove('categories', btn.dataset.delCat);
        app.toast('Kategori silindi.', 'info');
        app.rerenderCurrent();
      });
    });
  }

  /* ---------------- Modallar ---------------- */
  async function openTransactionModal(existing = null) {
    const app = global.NexusApp;
    const categories = await NexusDB.list('categories');
    const isEdit = Boolean(existing);
    const defaultType = existing?.type || 'expense';

    const catListHtml = (type, selected) => {
      const rows = categories.filter((c) => c.type === type);
      const fallback = type === 'income' ? ['Maaş', 'Freelance', 'Yatırım', 'Diğer'] : ['Market & Gıda', 'Kira & Aidat', 'Faturalar', 'Ulaşım & Yakıt', 'Diğer'];
      const names = rows.length ? rows.map((r) => r.name) : fallback;
      if (selected && !names.includes(selected)) names.unshift(selected);
      return names.map((n) => `<option value="${app.esc(n)}" ${selected === n ? 'selected' : ''}>${app.esc(n)}</option>`).join('');
    };

    app.openModal({
      title: isEdit ? 'İşlemi Düzenle' : 'Yeni Gelir / Gider',
      bodyHtml: `
        <form id="txForm" class="form-grid">
          <div class="form-group">
            <label class="form-label">İşlem Türü</label>
            <select class="select" name="type" id="txFormType">
              <option value="expense" ${defaultType === 'expense' ? 'selected' : ''}>Gider</option>
              <option value="income" ${defaultType === 'income' ? 'selected' : ''}>Gelir</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Tutar *</label>
            <input class="input" type="number" step="0.01" min="0.01" name="amount" value="${app.esc(existing?.amount ?? '')}" placeholder="0.00" required />
          </div>
          <div class="form-group full">
            <label class="form-label">Başlık *</label>
            <input class="input" name="title" value="${app.esc(existing?.title || '')}" placeholder="Örn: Market alışverişi" required />
          </div>
          <div class="form-group">
            <label class="form-label">Kategori</label>
            <select class="select" name="category" id="txFormCat">${catListHtml(defaultType, existing?.category)}</select>
          </div>
          <div class="form-group">
            <label class="form-label">Ödeme Yöntemi</label>
            <select class="select" name="paymentMethod">
              ${PAYMENT_METHODS.map((pm) => `<option value="${app.esc(pm)}" ${existing?.paymentMethod === pm ? 'selected' : ''}>${app.esc(pm)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Tarih</label>
            <input class="input" type="date" name="date" value="${app.esc(existing?.date || NexusDateUtil.isoDateOffset(0))}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Not</label>
            <input class="input" name="note" value="${app.esc(existing?.note || '')}" placeholder="Opsiyonel açıklama" />
          </div>
        </form>
      `,
      footerHtml: `
        <button class="btn" type="button" data-modal-close>Vazgeç</button>
        <button class="btn btn-primary" type="submit" form="txForm">${isEdit ? 'Güncelle' : 'Kaydet'}</button>
      `,
      onOpen: (el) => {
        el.querySelector('#txFormType').addEventListener('change', (e) => {
          el.querySelector('#txFormCat').innerHTML = catListHtml(e.target.value, '');
        });
        el.querySelector('#txForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            type: fd.get('type').toString(),
            amount: Number(fd.get('amount')),
            title: fd.get('title').toString().trim(),
            category: fd.get('category').toString(),
            paymentMethod: fd.get('paymentMethod').toString(),
            date: fd.get('date').toString(),
            note: fd.get('note').toString().trim()
          };
          if (!payload.title || !(payload.amount > 0)) return;
          if (isEdit) await NexusDB.update('transactions', { ...existing, ...payload });
          else await NexusDB.add('transactions', payload);
          selectedMonth = app.getMonthKey(payload.date) || selectedMonth;
          app.closeModal();
          app.toast(isEdit ? 'İşlem güncellendi.' : 'İşlem kaydedildi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  function openBudgetModal(existing, categories) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    const expCats = categories.filter((c) => c.type === 'expense').map((c) => c.name);
    if (existing?.category && !expCats.includes(existing.category)) expCats.unshift(existing.category);
    app.openModal({
      title: isEdit ? 'Bütçe Limitini Düzenle' : 'Yeni Bütçe Limiti',
      bodyHtml: `
        <form id="budForm" class="form-grid">
          <div class="form-group">
            <label class="form-label">Kategori</label>
            <select class="select" name="category">
              ${(expCats.length ? expCats : ['Market & Gıda', 'Faturalar', 'Ulaşım & Yakıt']).map((c) => `<option value="${app.esc(c)}" ${existing?.category === c ? 'selected' : ''}>${app.esc(c)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Aylık Limit *</label>
            <input class="input" type="number" step="0.01" min="1" name="limit" value="${app.esc(existing?.limit ?? '')}" required />
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="budForm">Kaydet</button>`,
      onOpen: (el) => {
        el.querySelector('#budForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = { category: fd.get('category').toString(), limit: Number(fd.get('limit')) };
          if (isEdit) await NexusDB.update('budgets', { ...existing, ...payload });
          else await NexusDB.add('budgets', payload);
          app.closeModal();
          app.toast('Bütçe limiti kaydedildi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  function openDebtModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Borç / Alacak Düzenle' : 'Yeni Borç / Alacak',
      bodyHtml: `
        <form id="debtForm" class="form-grid">
          <div class="form-group">
            <label class="form-label">Tür</label>
            <select class="select" name="type">
              <option value="receivable" ${existing?.type === 'receivable' ? 'selected' : ''}>Alacak</option>
              <option value="payable" ${existing?.type === 'payable' ? 'selected' : ''}>Borç</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Kişi / Kurum *</label>
            <input class="input" name="person" value="${app.esc(existing?.person || '')}" required />
          </div>
          <div class="form-group full">
            <label class="form-label">Açıklama</label>
            <input class="input" name="title" value="${app.esc(existing?.title || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Toplam Tutar *</label>
            <input class="input" type="number" step="0.01" min="1" name="amount" value="${app.esc(existing?.amount ?? '')}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Ödenen Tutar</label>
            <input class="input" type="number" step="0.01" min="0" name="paidAmount" value="${app.esc(existing?.paidAmount ?? 0)}" />
          </div>
          <div class="form-group full">
            <label class="form-label">Vade Tarihi</label>
            <input class="input" type="date" name="dueDate" value="${app.esc(existing?.dueDate || NexusDateUtil.isoDateOffset(30))}" />
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="debtForm">Kaydet</button>`,
      onOpen: (el) => {
        el.querySelector('#debtForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const amount = Number(fd.get('amount'));
          const paidAmount = Math.min(amount, Number(fd.get('paidAmount') || 0));
          const payload = {
            type: fd.get('type').toString(),
            person: fd.get('person').toString().trim(),
            title: fd.get('title').toString().trim(),
            amount,
            paidAmount,
            dueDate: fd.get('dueDate').toString(),
            status: paidAmount >= amount ? 'settled' : 'open'
          };
          if (isEdit) await NexusDB.update('debts', { ...existing, ...payload });
          else await NexusDB.add('debts', payload);
          app.closeModal();
          app.toast('Borç / alacak kaydedildi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  function openGoalModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Birikim Hedefini Düzenle' : 'Yeni Birikim Hedefi',
      bodyHtml: `
        <form id="goalForm" class="form-grid">
          <div class="form-group full">
            <label class="form-label">Hedef Adı *</label>
            <input class="input" name="name" value="${app.esc(existing?.name || '')}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Hedef Tutar *</label>
            <input class="input" type="number" step="0.01" min="1" name="targetAmount" value="${app.esc(existing?.targetAmount ?? '')}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Mevcut Birikim</label>
            <input class="input" type="number" step="0.01" min="0" name="currentAmount" value="${app.esc(existing?.currentAmount ?? 0)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Hedef Tarih</label>
            <input class="input" type="date" name="deadline" value="${app.esc(existing?.deadline || NexusDateUtil.isoDateOffset(180))}" />
          </div>
          <div class="form-group">
            <label class="form-label">Renk</label>
            <input class="input" type="color" name="color" value="${app.esc(existing?.color || '#06b6d4')}" style="height:42px;padding:4px;" />
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="goalForm">Kaydet</button>`,
      onOpen: (el) => {
        el.querySelector('#goalForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            name: fd.get('name').toString().trim(),
            targetAmount: Number(fd.get('targetAmount')),
            currentAmount: Number(fd.get('currentAmount') || 0),
            deadline: fd.get('deadline').toString(),
            color: fd.get('color').toString()
          };
          if (isEdit) await NexusDB.update('savingsGoals', { ...existing, ...payload });
          else await NexusDB.add('savingsGoals', payload);
          app.closeModal();
          app.toast('Birikim hedefi kaydedildi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  global.FinanceModule = { render, openTransactionModal };
})(window);
