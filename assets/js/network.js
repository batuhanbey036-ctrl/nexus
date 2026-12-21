/**
 * NEXUS – Wi-Fi Network & Remote Device Control Module (network.js)
 * Evdeki Wi-Fi'ye bağlı cihazları izleme, uzaktan kapatma ve ekran görüntüleme.
 * Yerel ağ taraması/kontrolü için NEXUS Local Bridge (veya gelecek C# API) ile haberleşir;
 * köprü bağlı değilken IndexedDB demo cihazlarıyla çalışır.
 */
(function (global) {
  'use strict';

  const TYPE_ICONS = {
    pc: 'monitor',
    tv: 'tv',
    server: 'server',
    phone: 'smartphone',
    iot: 'cpu'
  };

  let bridgeStatus = { connected: false, checked: false, ssid: '' };

  async function probeBridge() {
    const base = (SettingsStore.get('bridgeUrl') || '').replace(/\/+$/, '');
    if (!base) {
      bridgeStatus = { connected: false, checked: true, ssid: '' };
      return null;
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2200);
      const res = await fetch(`${base}/api/devices`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      bridgeStatus = { connected: true, checked: true, ssid: json.ssid || 'Ev Wi-Fi' };
      return Array.isArray(json.devices) ? json.devices : null;
    } catch {
      bridgeStatus = { connected: false, checked: true, ssid: '' };
      return null;
    }
  }

  async function render(container) {
    const app = global.NexusApp;
    const liveDevices = await probeBridge();
    let devices = liveDevices || (await NexusDB.list('devices'));

    const onlineCount = devices.filter((d) => d.online).length;
    const netInfo = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const connText = netInfo ? `${netInfo.effectiveType || 'wifi'} • ${netInfo.downlink || '—'} Mbps` : (navigator.onLine ? 'Çevrimiçi' : 'Çevrimdışı');

    container.innerHTML = `
      <div class="grid-4 mb-4">
        <div class="card kpi-card">
          <div class="kpi-top"><span>Ağ Durumu</span><div class="kpi-icon ${bridgeStatus.connected ? 'emerald' : 'amber'}"><i data-lucide="wifi"></i></div></div>
          <div class="kpi-value" style="font-size:19px;">${bridgeStatus.connected ? app.esc(bridgeStatus.ssid) : 'Tarayıcı Modu'}</div>
          <div class="kpi-foot">${app.esc(connText)}</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Bağlı Cihazlar</span><div class="kpi-icon cyan"><i data-lucide="laptop"></i></div></div>
          <div class="kpi-value">${onlineCount} / ${devices.length}</div>
          <div class="kpi-foot">${liveDevices ? 'Canlı LAN taraması' : 'Kayıtlı / Demo cihazlar'}</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Uzaktan Kapatma</span><div class="kpi-icon rose"><i data-lucide="power"></i></div></div>
          <div class="kpi-value">${devices.filter((d) => d.supportsPowerOff).length}</div>
          <div class="kpi-foot">Destekleyen cihaz</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Ekran Paylaşımı</span><div class="kpi-icon violet"><i data-lucide="cast"></i></div></div>
          <div class="kpi-value">${devices.filter((d) => d.supportsScreen).length}</div>
          <div class="kpi-foot">Uzak ekran destekli</div>
        </div>
      </div>

      <div class="card mb-4" style="border-color:${bridgeStatus.connected ? 'rgba(16,185,129,0.4)' : 'var(--border-accent)'};">
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <div style="max-width:740px;">
            <div class="flex items-center gap-2 mb-1">
              <span class="badge ${bridgeStatus.connected ? 'emerald' : 'amber'}">${bridgeStatus.connected ? 'NEXUS Bridge Bağlı' : 'Yerel Köprü Bağlı Değil (Demo / Manuel)'}</span>
              <strong style="font-size:14px;">Ev Wi-Fi &amp; Uzaktan Kontrol Mimarisi</strong>
            </div>
            <p class="card-subtitle" style="margin:0;">
              Tarayıcılar güvenlik gereği yerel Wi-Fi ağını doğrudan tarayamaz veya başka bir bilgisayarı kapatamaz.
              Gerçek LAN taraması, uzaktan kapatma ve canlı ekran görüntüsü için evdeki bir bilgisayarda <strong>NEXUS Bridge</strong> yerel servisini çalıştırabilirsiniz.
            </p>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <button class="btn btn-sm" type="button" id="bridgeGuideBtn"><i data-lucide="terminal"></i>Bridge Kurulumu</button>
            <button class="btn btn-sm" type="button" id="rescanNetBtn"><i data-lucide="refresh-cw"></i>Ağı Tara</button>
            <button class="btn btn-primary btn-sm" type="button" id="addDevBtn"><i data-lucide="plus"></i>Cihaz Ekle</button>
          </div>
        </div>
      </div>

      <div class="grid-2">
        ${devices.length ? devices.map((d) => {
          const ic = TYPE_ICONS[d.type] || 'cpu';
          return `
            <div class="card">
              <div class="flex items-center justify-between gap-3 mb-3">
                <div class="flex items-center gap-3">
                  <div class="kpi-icon ${d.online ? 'cyan' : ''}"><i data-lucide="${ic}"></i></div>
                  <div>
                    <div class="flex items-center gap-2">
                      <strong style="font-size:15.5px;">${app.esc(d.name)}</strong>
                      <span class="badge ${d.online ? 'emerald' : ''}">${d.online ? 'Çevrimiçi' : 'Kapalı'}</span>
                    </div>
                    <div class="text-muted mono" style="font-size:12px;">IP: ${app.esc(d.ip || '—')} • MAC: ${app.esc(d.mac || '—')}</div>
                  </div>
                </div>
                ${!liveDevices ? `
                  <div class="flex gap-1" style="gap:4px;">
                    <button class="icon-btn sm" type="button" data-dev-edit="${app.esc(d.id)}"><i data-lucide="pencil"></i></button>
                    <button class="icon-btn sm" type="button" data-dev-del="${app.esc(d.id)}"><i data-lucide="trash-2"></i></button>
                  </div>
                ` : ''}
              </div>

              <div class="flex items-center gap-2 flex-wrap mb-3" style="font-size:12px;color:var(--text-secondary);">
                <span class="badge">${app.esc(d.os || 'Bilinmiyor')}</span>
                ${d.cpu !== undefined ? `<span class="badge blue">CPU %${d.cpu}</span>` : ''}
                ${d.ram !== undefined ? `<span class="badge violet">RAM %${d.ram}</span>` : ''}
                ${d.notes ? `<span class="text-muted">${app.esc(d.notes)}</span>` : ''}
              </div>

              <div class="flex items-center gap-2 flex-wrap">
                <button class="btn btn-sm" type="button" data-dev-screen="${app.esc(d.id)}" ${!d.supportsScreen || !d.online ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''}>
                  <i data-lucide="monitor-play"></i>Ekranı Görüntüle
                </button>
                <button class="btn btn-sm ${d.online ? 'btn-danger' : 'btn-success'}" type="button" data-dev-power="${app.esc(d.id)}" ${!d.supportsPowerOff ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''}>
                  <i data-lucide="power"></i>${d.online ? 'Uzaktan Kapat' : 'Uyandır (WOL)'}
                </button>
              </div>
            </div>
          `;
        }).join('') : '<div class="card empty-state"><i data-lucide="wifi-off"></i><p>Kayıtlı ağ cihazı yok.</p></div>'}
      </div>
    `;

    document.getElementById('rescanNetBtn')?.addEventListener('click', () => {
      app.toast('Wi-Fi ağı yeniden taranıyor...', 'info');
      app.rerenderCurrent();
    });
    document.getElementById('addDevBtn')?.addEventListener('click', () => openDeviceModal());
    document.getElementById('bridgeGuideBtn')?.addEventListener('click', openBridgeGuideModal);

    container.querySelectorAll('[data-dev-edit]').forEach((b) => {
      b.onclick = async () => {
        const d = await NexusDB.get('devices', b.dataset.devEdit);
        if (d) openDeviceModal(d);
      };
    });
    container.querySelectorAll('[data-dev-del]').forEach((b) => {
      b.onclick = async () => {
        await NexusDB.remove('devices', b.dataset.devDel);
        app.toast('Cihaz silindi.', 'info');
        app.rerenderCurrent();
      };
    });

    container.querySelectorAll('[data-dev-power]').forEach((b) => {
      b.onclick = async () => {
        const id = b.dataset.devPower;
        const dev = devices.find((x) => x.id === id);
        if (!dev) return;
        const actionText = dev.online ? 'uzaktan kapatılsın mı?' : 'Wake-on-LAN ile açılsın mı?';
        const ok = await app.confirmDialog({
          title: dev.name,
          message: `${dev.name} (${dev.ip}) ${actionText}`,
          confirmText: dev.online ? 'Kapat' : 'Uyandır',
          danger: dev.online
        });
        if (!ok) return;

        if (bridgeStatus.connected) {
          try {
            const base = SettingsStore.get('bridgeUrl').replace(/\/+$/, '');
            const res = await fetch(`${base}/api/devices/${encodeURIComponent(id)}/power`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: dev.online ? 'shutdown' : 'wake' })
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            app.toast('Komut cihaza gönderildi.', 'success');
          } catch (err) {
            app.toast(`Bridge hatası: ${err.message}`, 'error');
          }
        } else {
          await NexusDB.update('devices', { ...dev, online: !dev.online });
          app.toast(dev.online ? `${dev.name} kapatıldı (Simülasyon).` : `${dev.name} uyandırıldı (Simülasyon).`, 'info');
        }
        app.rerenderCurrent();
      };
    });

    container.querySelectorAll('[data-dev-screen]').forEach((b) => {
      b.onclick = () => {
        const dev = devices.find((x) => x.id === b.dataset.devScreen);
        if (dev) openScreenPreviewModal(dev);
      };
    });
  }

  function openScreenPreviewModal(dev) {
    const app = global.NexusApp;
    const base = (SettingsStore.get('bridgeUrl') || '').replace(/\/+$/, '');
    const imgUrl = bridgeStatus.connected ? `${base}/api/devices/${encodeURIComponent(dev.id)}/screen?t=${Date.now()}` : '';

    app.openModal({
      title: `Uzak Ekran – ${dev.name}`,
      size: 'lg',
      bodyHtml: `
        <div class="device-screen-preview mb-3">
          ${imgUrl ? `
            <img src="${app.esc(imgUrl)}" alt="Uzak Ekran" style="width:100%;height:100%;object-fit:contain;" />
          ` : `
            <i data-lucide="monitor" style="width:52px;height:52px;color:var(--accent-1-bright);margin-bottom:10px;"></i>
            <strong>${app.esc(dev.name)} (${app.esc(dev.ip)})</strong>
            <p class="text-muted" style="font-size:12.5px;max-width:440px;text-align:center;margin:6px 0 0;">
              Canlı ekran akışı için ev ağınızda <strong>NEXUS Bridge</strong> servisinin çalışıyor olması gerekir.
              Bağlandığında bu alanda cihazın gerçek zamanlı ekran görüntüsü gösterilir.
            </p>
          `}
        </div>
        <div class="flex items-center justify-between text-muted" style="font-size:12px;">
          <span>İşletim Sistemi: ${app.esc(dev.os || '—')}</span>
          <span>IP: ${app.esc(dev.ip || '—')}</span>
        </div>
      `,
      footerHtml: `
        <button class="btn" type="button" data-modal-close>Kapat</button>
        <button class="btn btn-primary" type="button" id="refreshScreenBtn"><i data-lucide="refresh-cw"></i>Ekranı Yenile</button>
      `,
      onOpen: (el) => {
        el.querySelector('#refreshScreenBtn').onclick = () => openScreenPreviewModal(dev);
      }
    });
  }

  function openBridgeGuideModal() {
    const app = global.NexusApp;
    const bridgeCode = `// nexus-bridge.js (Ev PC / Raspberry Pi üzerinde: node nexus-bridge.js)
const http = require('http');
const { exec } = require('child_process');
const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req.url === '/api/devices') {
    exec('arp -a', (err, stdout) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ssid: 'Ev Wi-Fi', devices: [
        { id: 'local-pc', name: 'Ana Bilgisayar', type: 'pc', ip: '127.0.0.1', mac: 'LOCAL', os: process.platform, online: true, supportsPowerOff: true, supportsScreen: true }
      ], rawArp: stdout || '' }));
    });
    return;
  }
  res.writeHead(404); res.end();
});
server.listen(8787, () => console.log('NEXUS Bridge http://localhost:8787'));`;

    app.openModal({
      title: 'NEXUS Local Bridge Kurulumu',
      size: 'lg',
      bodyHtml: `
        <p style="margin-top:0;font-size:13px;color:var(--text-secondary);">
          Evdeki Wi-Fi cihazlarını gerçek zamanlı görmek, uzaktan kapatmak veya ekran görüntüsü almak için kendi bilgisayarınızda çalışan hafif bir köprü servisi kullanabilirsiniz.
          Aşağıdaki örnek Node.js kodunu <code>nexus-bridge.js</code> olarak kaydedip çalıştırın:
        </p>
        <pre style="padding:12px;border-radius:12px;background:rgba(5,8,15,0.85);color:#67e8f9;font-size:11.5px;overflow:auto;max-height:240px;">${app.esc(bridgeCode)}</pre>
        <div class="form-group mt-3">
          <label class="form-label">Bridge Adresi</label>
          <input class="input mono" id="modalBridgeUrl" value="${app.esc(SettingsStore.get('bridgeUrl') || 'http://localhost:8787')}" />
        </div>
      `,
      footerHtml: `
        <button class="btn" type="button" data-modal-close>Kapat</button>
        <button class="btn btn-primary" type="button" id="saveBridgeUrlBtn">Kaydet &amp; Test Et</button>
      `,
      onOpen: (el) => {
        el.querySelector('#saveBridgeUrlBtn').onclick = () => {
          SettingsStore.set({ bridgeUrl: el.querySelector('#modalBridgeUrl').value.trim() });
          app.closeModal();
          app.rerenderCurrent();
        };
      }
    });
  }

  function openDeviceModal(existing = null) {
    const app = global.NexusApp;
    const isEdit = Boolean(existing);
    app.openModal({
      title: isEdit ? 'Cihazı Düzenle' : 'Yeni Ağ Cihazı Ekle',
      bodyHtml: `
        <form id="devForm" class="form-grid">
          <div class="form-group full"><label class="form-label">Cihaz Adı *</label><input class="input" name="name" value="${app.esc(existing?.name || '')}" required /></div>
          <div class="form-group"><label class="form-label">Tür</label>
            <select class="select" name="type">
              <option value="pc" ${existing?.type === 'pc' ? 'selected' : ''}>Bilgisayar (PC)</option>
              <option value="tv" ${existing?.type === 'tv' ? 'selected' : ''}>Smart TV</option>
              <option value="server" ${existing?.type === 'server' ? 'selected' : ''}>Sunucu / Raspberry Pi</option>
              <option value="phone" ${existing?.type === 'phone' ? 'selected' : ''}>Telefon / Tablet</option>
              <option value="iot" ${existing?.type === 'iot' ? 'selected' : ''}>Akıllı Ev / IoT</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">İşletim Sistemi</label><input class="input" name="os" value="${app.esc(existing?.os || 'Windows 11')}" /></div>
          <div class="form-group"><label class="form-label">IP Adresi</label><input class="input mono" name="ip" value="${app.esc(existing?.ip || '192.168.1.')}" /></div>
          <div class="form-group"><label class="form-label">MAC Adresi</label><input class="input mono" name="mac" value="${app.esc(existing?.mac || '')}" /></div>
          <div class="form-group full flex gap-4" style="flex-direction:row;">
            <label class="flex items-center gap-2"><input type="checkbox" name="supportsPowerOff" ${existing?.supportsPowerOff ? 'checked' : ''} /> Uzaktan kapatma destekli</label>
            <label class="flex items-center gap-2"><input type="checkbox" name="supportsScreen" ${existing?.supportsScreen ? 'checked' : ''} /> Ekran izleme destekli</label>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn" type="button" data-modal-close>Vazgeç</button><button class="btn btn-primary" type="submit" form="devForm">${isEdit ? 'Güncelle' : 'Ekle'}</button>`,
      onOpen: (el) => {
        el.querySelector('#devForm').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            name: fd.get('name').toString().trim(),
            type: fd.get('type').toString(),
            os: fd.get('os').toString().trim(),
            ip: fd.get('ip').toString().trim(),
            mac: fd.get('mac').toString().trim().toUpperCase(),
            online: existing ? Boolean(existing.online) : true,
            supportsPowerOff: fd.get('supportsPowerOff') === 'on',
            supportsScreen: fd.get('supportsScreen') === 'on'
          };
          if (!payload.name) return;
          if (isEdit) await NexusDB.update('devices', { ...existing, ...payload });
          else await NexusDB.add('devices', payload);
          app.closeModal();
          app.toast('Cihaz kaydedildi.', 'success');
          app.rerenderCurrent();
        };
      }
    });
  }

  global.NetworkModule = { render };
})(window);
