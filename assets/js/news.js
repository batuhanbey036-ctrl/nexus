/**
 * NEXUS – Live Breaking News & Ticker Module (news.js)
 * Türkiye son dakika haberlerini RSS -> JSON köprüsü ile çeker ve alt kayar yazı çubuğunda gösterir.
 */
(function (global) {
  'use strict';

  const RSS_FEEDS = {
    gundem: { label: 'Gündem', url: 'https://www.trthaber.com/sondakika.rss' },
    ekonomi: { label: 'Ekonomi', url: 'https://www.trthaber.com/ekonomi_articles.rss' },
    teknoloji: { label: 'Teknoloji', url: 'https://www.trthaber.com/bilim_teknoloji_articles.rss' },
    spor: { label: 'Spor', url: 'https://www.trthaber.com/spor_articles.rss' }
  };

  const FALLBACK_NEWS = [
    { title: 'NEXUS Canlı Haber Bandı hazır — İnternet bağlantısı sağlandığında son dakika başlıkları otomatik güncellenir.', source: 'NEXUS', link: '#' },
    { title: 'Türkiye 81 il hava durumu verileri Open-Meteo üzerinden anlık takip edilebilir.', source: 'Bilgi', link: '#' },
    { title: 'Gemini Sesli Asistan ile konuşarak görev, harcama ve takvim etkinliği ekleyebilirsiniz.', source: 'İpucu', link: '#' },
    { title: 'Evdeki Wi-Fi cihazlarını Ağ & Cihazlar ekranından izleyebilir ve yönetebilirsiniz.', source: 'Sistem', link: '#' }
  ];

  let cachedItems = [];
  let lastFetchAt = 0;

  async function fetchNews(force = false) {
    const cat = SettingsStore.get('newsCategory') || 'gundem';
    const feed = RSS_FEEDS[cat] || RSS_FEEDS.gundem;

    if (!force && cachedItems.length && (Date.now() - lastFetchAt < 10 * 60 * 1000)) {
      return cachedItems;
    }

    try {
      const apiUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.url)}`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(apiUrl, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('RSS alınamadı');
      const json = await res.json();
      if (json.status === 'ok' && Array.isArray(json.items) && json.items.length) {
        cachedItems = json.items.slice(0, 14).map((it) => ({
          title: (it.title || '').replace(/\s+/g, ' ').trim(),
          source: feed.label,
          link: it.link || '#',
          pubDate: it.pubDate || ''
        }));
        lastFetchAt = Date.now();
        return cachedItems;
      }
      throw new Error('Boş haber listesi');
    } catch {
      return cachedItems.length ? cachedItems : FALLBACK_NEWS;
    }
  }

  async function renderTicker(force = false) {
    const bar = document.getElementById('newsTickerBar');
    if (!bar) return;

    const enabled = SettingsStore.get('showNewsTicker') !== false;
    document.body.classList.toggle('has-ticker', enabled);
    bar.classList.toggle('hidden', !enabled);
    if (!enabled) return;

    const track = document.getElementById('newsTickerTrack');
    if (!track) return;

    const items = await fetchNews(force);
    const esc = global.NexusApp?.esc || ((s) => String(s));

    track.innerHTML = items.map((it) => `
      <a class="ticker-item" href="${esc(it.link)}" target="_blank" rel="noopener noreferrer">
        <span class="ticker-src">${esc(it.source)}</span>
        <span>${esc(it.title)}</span>
      </a>
    `).join('');
  }

  function openNewsModal() {
    const app = global.NexusApp;
    const cat = SettingsStore.get('newsCategory') || 'gundem';
    const items = cachedItems.length ? cachedItems : FALLBACK_NEWS;

    app.openModal({
      title: 'Son Dakika Haberleri',
      size: 'lg',
      bodyHtml: `
        <div class="flex items-center justify-between gap-2 flex-wrap mb-3">
          <div class="tab-bar">
            ${Object.entries(RSS_FEEDS).map(([k, v]) => `
              <button class="tab-btn ${cat === k ? 'active' : ''}" type="button" data-ncat="${k}">${v.label}</button>
            `).join('')}
          </div>
          <button class="btn btn-sm" type="button" id="refreshNewsModalBtn"><i data-lucide="refresh-cw"></i>Yenile</button>
        </div>
        <div class="list-stack" style="max-height:380px;overflow-y:auto;">
          ${items.map((it) => `
            <a class="list-item" href="${app.esc(it.link)}" target="_blank" rel="noopener noreferrer">
              <span class="badge rose">Son Dakika</span>
              <div class="item-body">
                <div class="item-title" style="white-space:normal;">${app.esc(it.title)}</div>
                <div class="item-meta">${app.esc(it.source)} ${it.pubDate ? `• ${app.esc(it.pubDate)}` : ''}</div>
              </div>
              <i data-lucide="external-link" style="width:15px;height:15px;color:var(--text-muted);"></i>
            </a>
          `).join('')}
        </div>
      `,
      onOpen: (el) => {
        el.querySelectorAll('[data-ncat]').forEach((b) => {
          b.onclick = async () => {
            SettingsStore.set({ newsCategory: b.dataset.ncat });
            cachedItems = [];
            await renderTicker(true);
            openNewsModal();
          };
        });
        el.querySelector('#refreshNewsModalBtn').onclick = async () => {
          await renderTicker(true);
          openNewsModal();
        };
      }
    });
  }

  global.NexusNews = { fetchNews, renderTicker, openNewsModal, RSS_FEEDS };
})(window);
