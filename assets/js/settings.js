/**
 * NEXUS – Settings, Backup, Restore & Architecture Panel (settings.js)
 */
(function (global) {
  'use strict';

  async function render(container) {
    const app = global.NexusApp;
    const settings = SettingsStore.getAll();
    const stats = await NexusDB.getStorageStats();
    const usedMB = stats.estimate?.usage ? (stats.estimate.usage / (1024 * 1024)).toFixed(2) : '—';

    container.innerHTML = `
      <div class="grid-2 mb-4">
        <!-- Profil & Görünüm -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="user-cog"></i>Profil &amp; Bölge Ayarları</h3>
          </div>
          <form id="settingsForm" class="form-grid">
            <div class="form-group">
              <label class="form-label">Kullanıcı Adı</label>
              <input class="input" name="userName" value="${app.esc(settings.userName || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">Para Birimi</label>
              <select class="select" name="currency">
                <option value="TRY" ${settings.currency === 'TRY' ? 'selected' : ''}>₺ Türk Lirası (TRY)</option>
                <option value="USD" ${settings.currency === 'USD' ? 'selected' : ''}>$ ABD Doları (USD)</option>
                <option value="EUR" ${settings.currency === 'EUR' ? 'selected' : ''}>€ Euro (EUR)</option>
              </select>
            </div>
            <div class="form-group full">
              <label class="form-label">Türkiye İl Seçimi (81 İl)</label>
              <select class="select" id="cityPresetSel">
                ${(global.TR_PROVINCES || app.CITY_PRESETS).map((c) => `<option value="${app.esc(c.name)}" ${settings.city === c.name ? 'selected' : ''}>${c.plate ? String(c.plate).padStart(2, '0') + ' - ' : ''}${app.esc(c.name)}</option>`).join('')}
                <option value="__custom__" ${!(global.TR_PROVINCES || app.CITY_PRESETS).some((c) => c.name === settings.city) ? 'selected' : ''}>Özel Şehir (${app.esc(settings.city)})</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Şehir Adı</label>
              <input class="input" name="city" id="cityNameInput" value="${app.esc(settings.city || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">Koordinatlar (Enlem / Boylam)</label>
              <div class="flex gap-2">
                <input class="input mono" name="lat" id="latInput" type="number" step="0.0001" value="${settings.latitude}" />
                <input class="input mono" name="lon" id="lonInput" type="number" step="0.0001" value="${settings.longitude}" />
              </div>
            </div>
            <div class="form-group full">
              <label class="flex items-center gap-2" style="cursor:pointer;">
                <input type="checkbox" name="showNewsTicker" ${settings.showNewsTicker !== false ? 'checked' : ''} />
                <span>Alt kısımda son dakika haber kayar yazı bandını göster</span>
              </label>
            </div>
            <div class="form-group full">
              <label class="flex items-center gap-2" style="cursor:pointer;">
                <input type="checkbox" name="reducedMotion" ${settings.reducedMotion ? 'checked' : ''} />
                <span>Azaltılmış Hareket (Reduced Motion – animasyonları minimize et)</span>
              </label>
            </div>
            <div class="form-group full">
              <label class="flex items-center gap-2" style="cursor:pointer;">
                <input type="checkbox" name="tvPixelShift" ${settings.tvPixelShift ? 'checked' : ''} />
                <span>TV Modu OLED ekran yanma koruması (hafif piksel kaydırma)</span>
              </label>
            </div>
            <div class="form-group full">
              <button class="btn btn-primary" type="submit"><i data-lucide="save"></i>Ayarları Kaydet</button>
            </div>
          </form>
        </div>

        <!-- Tema & Dashboard -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="palette"></i>Görünüm Modu, Tema &amp; Entegrasyonlar</h3>
          </div>
          <p class="card-subtitle mb-2">Arayüz Modu:</p>
          <div class="swatch-row mb-3">
            <button class="theme-swatch ${settings.colorMode !== 'light' ? 'active' : ''}" type="button" data-mode-pick="dark">
              <i data-lucide="moon" style="width:16px;height:16px;"></i> Koyu Mod
            </button>
            <button class="theme-swatch ${settings.colorMode === 'light' ? 'active' : ''}" type="button" data-mode-pick="light">
              <i data-lucide="sun" style="width:16px;height:16px;"></i> Açık Mod
            </button>
          </div>
          <p class="card-subtitle mb-2">Vurgu Rengi:</p>
          <div class="swatch-row mb-4">
            <button class="theme-swatch ${settings.accentTheme === 'cyan' ? 'active' : ''}" type="button" data-theme-pick="cyan">
              <span class="orb" style="background:linear-gradient(135deg,#06b6d4,#3b82f6);"></span> Turkuaz &amp; Mavi
            </button>
            <button class="theme-swatch ${settings.accentTheme === 'emerald' ? 'active' : ''}" type="button" data-theme-pick="emerald">
              <span class="orb" style="background:linear-gradient(135deg,#10b981,#06b6d4);"></span> Zümrüt &amp; Turkuaz
            </button>
            <button class="theme-swatch ${settings.accentTheme === 'sapphire' ? 'active' : ''}" type="button" data-theme-pick="sapphire">
              <span class="orb" style="background:linear-gradient(135deg,#3b82f6,#8b5cf6);"></span> Safir &amp; Mor
            </button>
          </div>
          <div class="divider"></div>
          <div class="flex flex-wrap gap-2">
            <button class="btn" type="button" id="openWmFromSetBtn"><i data-lucide="sliders-horizontal"></i>Widget Gizle / Sırala</button>
            <button class="btn" type="button" id="setInstallPwaBtn"><i data-lucide="download"></i>Uygulama Olarak Yükle (PWA)</button>
            <a class="btn" href="./tv.html"><i data-lucide="tv"></i>TV Modunu Aç</a>
          </div>
          <div class="divider"></div>
          <form id="integrationsForm" class="form-grid">
            <div class="form-group full">
              <label class="form-label">Gemini API Anahtarı (Sesli Asistan için opsiyonel)</label>
              <input class="input mono" type="password" name="geminiApiKey" value="${app.esc(settings.geminiApiKey || '')}" placeholder="AIza..." />
            </div>
            <div class="form-group">
              <label class="form-label">Gemini Model</label>
              <select class="select" name="geminiModel">
                <option value="gemini-2.5-flash" ${settings.geminiModel === 'gemini-2.5-flash' ? 'selected' : ''}>gemini-2.5-flash</option>
                <option value="gemini-2.0-flash" ${settings.geminiModel === 'gemini-2.0-flash' ? 'selected' : ''}>gemini-2.0-flash</option>
                <option value="gemini-2.5-pro" ${settings.geminiModel === 'gemini-2.5-pro' ? 'selected' : ''}>gemini-2.5-pro</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Ev Wi-Fi Bridge URL</label>
              <input class="input mono" name="bridgeUrl" value="${app.esc(settings.bridgeUrl || 'http://localhost:8787')}" />
            </div>
            <div class="form-group full">
              <button class="btn btn-sm btn-primary" type="submit"><i data-lucide="key"></i>Entegrasyonları Kaydet</button>
            </div>
          </form>
          <div class="divider"></div>
          <div class="card-subtitle">
            <strong class="text-cyan">Depolama Durumu:</strong> ${app.esc(stats.adapter)} aktif •
            <strong>${stats.total}</strong> toplam kayıt • Tahmini alan: <strong>${usedMB} MB</strong>
          </div>
          ${settings.demoActive ? `
            <div class="mt-3" style="padding:12px 14px;border-radius:12px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);font-size:12.5px;color:#fcd34d;">
              <strong>Demo Veri Aktif:</strong> Şu an gösterilen örnek veriler ilk kurulumda otomatik eklendi. Aşağıdaki butonlardan tümünü temizleyip kendi verilerinizle başlayabilirsiniz.
            </div>
          ` : ''}
        </div>
      </div>

      <div class="grid-2 mb-4">
        <!-- Yedekleme & Geri Yükleme -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="hard-drive-download"></i>JSON Yedekleme &amp; Geri Yükleme</h3>
          </div>
          <p class="card-subtitle mb-3">Tüm modüllerdeki verilerinizi ve ayarlarınızı tek bir JSON dosyası olarak dışa aktarın veya geri yükleyin.</p>
          <div class="flex flex-wrap gap-2 mb-4">
            <button class="btn btn-primary" type="button" id="exportJsonBtn"><i data-lucide="download"></i>JSON Yedeği İndir</button>
            <label class="btn" style="cursor:pointer;">
              <i data-lucide="upload"></i>JSON Geri Yükle
              <input type="file" id="importJsonInput" accept="application/json,.json" hidden />
            </label>
          </div>
          <div class="divider"></div>
          <p class="card-subtitle mb-2"><strong>CSV Dışa Aktarma (Excel Uyumlu)</strong></p>
          <div class="flex flex-wrap gap-2">
            ${[
              ['transactions', 'Finans'],
              ['tasks', 'Görevler'],
              ['events', 'Takvim'],
              ['shopping', 'Alışveriş'],
              ['inventory', 'Envanter'],
              ['vehicleLogs', 'Araç Kayıtları'],
              ['notes', 'Notlar']
            ].map(([st, lbl]) => `<button class="btn btn-sm" type="button" data-csv-store="${st}"><i data-lucide="file-spreadsheet"></i>${lbl}</button>`).join('')}
          </div>
        </div>

        <!-- Veri Yönetimi & Gelecek Backend -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><i data-lucide="database"></i>Veri Yönetimi &amp; Mimari</h3>
          </div>
          <p class="card-subtitle mb-3">Demo verileri yeniden yükleyebilir veya tüm tarayıcı verilerini temizleyebilirsiniz.</p>
          <div class="flex flex-wrap gap-2 mb-4">
            <button class="btn" type="button" id="reloadDemoBtn"><i data-lucide="sparkles"></i>Demo Verileri Yükle</button>
            <button class="btn btn-danger" type="button" id="wipeAllBtn"><i data-lucide="trash-2"></i>Tüm Verileri Sil</button>
          </div>
          <div class="divider"></div>
          <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.6;">
            <strong class="text-cyan">Gelecek Backend Hazırlığı:</strong><br/>
            <code>assets/js/database.js</code> dosyası <strong>Adapter Pattern</strong> ile tasarlanmıştır.
            İlk sürümde <code>IndexedDBAdapter</code> aktiftir. İleride <strong>C# ASP.NET Core Web API</strong> veya
            <strong>Supabase</strong> bağlandığında arayüz kodları değişmeden yalnızca
            <code>NexusDB.setAdapter(new NexusAdapters.RemoteApiAdapter(url))</code> çağrısı yeterlidir.
          </div>
          <div class="form-group mt-3">
            <label class="form-label">Gelecek API URL (Opsiyonel Not)</label>
            <input class="input mono" id="apiBaseInput" value="${app.esc(settings.apiBaseUrl || '')}" placeholder="https://api.orneksite.com/api/v1" />
          </div>
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-header">
          <div>
            <h3 class="card-title"><i data-lucide="cloud"></i>Supabase Bulut Senkronizasyonu, Auth &amp; Realtime</h3>
            <p class="card-subtitle">Yapılandırılmazsa uygulama yerel IndexedDB modunda çalışır. Kaynak kodunda gizli anahtar tutulmaz; yalnızca public Anon Key kullanın ve <code>supabase/schema.sql</code> ile RLS'yi etkinleştirin.</p>
          </div>
          <span class="badge ${global.NexusSupabase?.getSession?.() ? 'emerald' : ''}">
            ${global.NexusSupabase?.getSession?.() ? 'Oturum Açık' : 'Yerel Mod'}
          </span>
        </div>

        <div class="grid-2">
          <form id="supabaseConfigForm" class="form-grid">
            <div class="form-group full">
              <label class="form-label">Supabase Project URL</label>
              <input class="input mono" name="supabaseUrl" value="${app.esc(settings.supabaseUrl || '')}" placeholder="https://xxxx.supabase.co" />
            </div>
            <div class="form-group full">
              <label class="form-label">Supabase Public Anon / Publishable Key</label>
              <input class="input mono" type="password" name="supabaseAnonKey" value="${app.esc(settings.supabaseAnonKey || '')}" placeholder="eyJhbGciOi..." />
            </div>
            <div class="form-group full">
              <button class="btn btn-sm btn-primary" type="submit"><i data-lucide="save"></i>Supabase Ayarını Kaydet</button>
            </div>
          </form>

          <div>
            ${global.NexusSupabase?.getSession?.() ? `
              <div class="mb-3" style="padding:12px;border-radius:12px;background:rgba(34,197,94,0.12);border:1px solid rgba(34,197,94,0.3);">
                <strong>Bağlı Kullanıcı:</strong> ${app.esc(global.NexusSupabase.getSession().user?.email || 'Kullanıcı')}
              </div>
              <div class="flex flex-wrap gap-2">
                <button class="btn btn-primary btn-sm" type="button" id="sbPushBtn"><i data-lucide="cloud-upload"></i>Verileri Buluta Gönder</button>
                <button class="btn btn-sm" type="button" id="sbPullBtn"><i data-lucide="cloud-download"></i>Buluttan İndir</button>
                <button class="btn btn-danger btn-sm" type="button" id="sbLogoutBtn"><i data-lucide="log-out"></i>Çıkış Yap</button>
              </div>
            ` : `
              <form id="supabaseAuthForm" class="form-grid">
                <div class="form-group full"><label class="form-label">E-posta</label><input class="input" type="email" name="email" placeholder="ornek@mail.com" required /></div>
                <div class="form-group full"><label class="form-label">Şifre</label><input class="input" type="password" name="password" placeholder="••••••" required /></div>
                <div class="form-group full flex gap-2" style="flex-direction:row;">
                  <button class="btn btn-primary btn-sm" type="submit" data-auth-act="signin">Giriş Yap</button>
                  <button class="btn btn-sm" type="button" id="sbSignUpBtn">Kayıt Ol</button>
                </div>
              </form>
            `}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><i data-lucide="bar-chart-horizontal"></i>IndexedDB Kayıt Dağılımı</h3>
          <span class="badge cyan">${stats.total} toplam kayıt</span>
        </div>
        <div class="flex flex-wrap gap-2">
          ${Object.entries(stats.counts).map(([k, v]) => `<span class="badge">${app.esc(k)}: <strong>${v}</strong></span>`).join('')}
        </div>
      </div>
    `;

    // City preset selector
    document.getElementById('cityPresetSel')?.addEventListener('change', (e) => {
      const list = global.TR_PROVINCES || app.CITY_PRESETS;
      const preset = list.find((c) => c.name === e.target.value);
      if (preset) {
        document.getElementById('cityNameInput').value = preset.name;
        document.getElementById('latInput').value = preset.lat;
        document.getElementById('lonInput').value = preset.lon;
      }
    });

    // Save settings
    document.getElementById('settingsForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const cur = fd.get('currency').toString();
      const symMap = { TRY: '₺', USD: '$', EUR: '€' };
      SettingsStore.set({
        userName: fd.get('userName').toString().trim() || 'Kullanıcı',
        currency: cur,
        currencySymbol: symMap[cur] || '₺',
        city: fd.get('city').toString().trim() || 'İstanbul',
        latitude: Number(fd.get('lat')) || 41.0082,
        longitude: Number(fd.get('lon')) || 28.9784,
        showNewsTicker: fd.get('showNewsTicker') === 'on',
        reducedMotion: fd.get('reducedMotion') === 'on',
        tvPixelShift: fd.get('tvPixelShift') === 'on',
        apiBaseUrl: document.getElementById('apiBaseInput')?.value.trim() || ''
      });
      localStorage.removeItem('nexus_weather_cache_v1');
      app.applyTheme();
      global.NexusNews?.renderTicker?.(true);
      app.toast('Ayarlar kaydedildi.', 'success');
      app.rerenderCurrent();
    });

    // Integrations form
    document.getElementById('integrationsForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      SettingsStore.set({
        geminiApiKey: fd.get('geminiApiKey').toString().trim(),
        geminiModel: fd.get('geminiModel').toString(),
        bridgeUrl: fd.get('bridgeUrl').toString().trim()
      });
      app.toast('Entegrasyon ayarları kaydedildi.', 'success');
    });

    // Mode picker (Dark / Light)
    container.querySelectorAll('[data-mode-pick]').forEach((btn) => {
      btn.onclick = () => {
        SettingsStore.set({ colorMode: btn.dataset.modePick });
        app.applyTheme();
        app.toast(btn.dataset.modePick === 'light' ? 'Açık moda geçildi.' : 'Koyu moda geçildi.', 'success');
        app.rerenderCurrent();
      };
    });

    // Theme picker
    container.querySelectorAll('[data-theme-pick]').forEach((btn) => {
      btn.onclick = () => {
        SettingsStore.set({ accentTheme: btn.dataset.themePick });
        app.applyTheme();
        app.toast('Tema güncellendi.', 'success');
        app.rerenderCurrent();
      };
    });

    document.getElementById('openWmFromSetBtn')?.addEventListener('click', () => global.DashboardModule?.openWidgetManagerModal?.());
    document.getElementById('setInstallPwaBtn')?.addEventListener('click', () => app.triggerInstall());

    // JSON Export
    document.getElementById('exportJsonBtn')?.addEventListener('click', async () => {
      const payload = await NexusDB.exportAll();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexus-yedek-${NexusDateUtil.isoDateOffset(0)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      app.toast('JSON yedeği indirildi.', 'success');
    });

    // JSON Import
    document.getElementById('importJsonInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const payload = JSON.parse(text);
        const ok = await app.confirmDialog({
          title: 'JSON Yedeğini Geri Yükle',
          message: `"${file.name}" dosyasındaki veriler mevcut tarayıcı verilerinin üzerine yazılacak. Devam edilsin mi?`,
          confirmText: 'Geri Yükle',
          danger: false
        });
        if (!ok) return;
        await NexusDB.importAll(payload, { mode: 'replace' });
        app.applyTheme();
        app.toast('Yedek başarıyla geri yüklendi!', 'success');
        app.rerenderCurrent();
      } catch (err) {
        app.toast(`Yedek okunamadı: ${err.message}`, 'error', 4500);
      } finally {
        e.target.value = '';
      }
    });

    // CSV buttons
    container.querySelectorAll('[data-csv-store]').forEach((btn) => {
      btn.onclick = async () => {
        const store = btn.dataset.csvStore;
        const c = await NexusDB.downloadCSV(store);
        app.toast(`${store}: ${c} kayıt CSV olarak indirildi.`, 'success');
      };
    });

    // Demo & Wipe
    document.getElementById('reloadDemoBtn')?.addEventListener('click', async () => {
      const ok = await app.confirmDialog({
        title: 'Demo Verileri Yükle',
        message: 'Mevcut veriler temizlenip örnek demo verileri yeniden yüklensin mi?',
        confirmText: 'Demo Yükle',
        danger: false
      });
      if (!ok) return;
      await NexusDB.loadDemoData();
      app.toast('Demo verileri yüklendi.', 'success');
      app.rerenderCurrent();
    });

    document.getElementById('wipeAllBtn')?.addEventListener('click', async () => {
      const ok = await app.confirmDialog({
        title: 'Tüm Verileri Kalıcı Sil',
        message: 'IndexedDB içindeki tüm kayıtlar silinecek. Önce JSON yedeği almanız önerilir!',
        confirmText: 'Hepsini Sil',
        danger: true
      });
      if (!ok) return;
      await NexusDB.wipeAllData();
      app.toast('Tüm veriler temizlendi. Temiz bir başlangıç hazır.', 'info');
      app.rerenderCurrent();
    });

    // Supabase Config & Auth
    document.getElementById('supabaseConfigForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      SettingsStore.set({
        supabaseUrl: fd.get('supabaseUrl').toString().trim(),
        supabaseAnonKey: fd.get('supabaseAnonKey').toString().trim()
      });
      app.toast('Supabase bağlantı ayarları kaydedildi.', 'success');
      app.rerenderCurrent();
    });

    document.getElementById('supabaseAuthForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await global.NexusSupabase.signIn(fd.get('email').toString().trim(), fd.get('password').toString());
        app.toast('Supabase oturumu açıldı!', 'success');
        app.rerenderCurrent();
      } catch (err) {
        app.toast(err.message, 'error', 4500);
      }
    });

    document.getElementById('sbSignUpBtn')?.addEventListener('click', async () => {
      const form = document.getElementById('supabaseAuthForm');
      if (!form) return;
      const fd = new FormData(form);
      try {
        await global.NexusSupabase.signUp(fd.get('email').toString().trim(), fd.get('password').toString());
        app.toast('Kayıt başarılı! E-posta onayı gerekiyorsa gelen kutunuzu kontrol edin.', 'success', 5000);
        app.rerenderCurrent();
      } catch (err) {
        app.toast(err.message, 'error', 4500);
      }
    });

    document.getElementById('sbLogoutBtn')?.addEventListener('click', async () => {
      await global.NexusSupabase.signOut();
      app.toast('Supabase oturumu kapatıldı.', 'info');
      app.rerenderCurrent();
    });

    document.getElementById('sbPushBtn')?.addEventListener('click', async () => {
      try {
        const count = await global.NexusSupabase.pushLocalToCloud();
        app.toast(`${count} kayıt Supabase bulutuna senkronize edildi.`, 'success');
      } catch (err) {
        app.toast(err.message, 'error', 4500);
      }
    });

    document.getElementById('sbPullBtn')?.addEventListener('click', async () => {
      try {
        const count = await global.NexusSupabase.pullCloudToLocal();
        app.toast(`${count} kayıt buluttan indirildi.`, 'success');
        app.rerenderCurrent();
      } catch (err) {
        app.toast(err.message, 'error', 4500);
      }
    });
  }

  global.SettingsModule = { render };
})(window);
