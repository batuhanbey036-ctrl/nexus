/**
 * NEXUS – Gemini Sesli & Akıllı Komut Asistanı (assistant.js)
 * Web Speech API (tr-TR) + Gemini API + Yerel Akıllı Komut Ayrıştırıcı
 */
(function (global) {
  'use strict';

  const chatHistory = [
    {
      role: 'assistant',
      text: 'Merhaba! Ben NEXUS Asistan. Mikrofonla veya yazarak komut verebilirsiniz. Örnek: "500 TL market gideri ekle", "Yarına saat 14:00 toplantı ekle", "Ankara hava durumunu göster", "Açık moda geç".'
    }
  ];

  let recognition = null;
  let isListening = false;

  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'tr-TR';
      u.rate = 1.05;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  /* ---------------- Yerel Komut Yürütücü ---------------- */
  async function executeAction(actionObj) {
    const app = global.NexusApp;
    if (!actionObj || !actionObj.type) return null;

    switch (actionObj.type) {
      case 'navigate': {
        if (app.ROUTES[actionObj.route]) {
          await app.navigate(actionObj.route);
          return `${app.ROUTES[actionObj.route].title} ekranı açıldı.`;
        }
        return null;
      }
      case 'add_task': {
        await NexusDB.add('tasks', {
          title: actionObj.title || 'Sesli Görev',
          description: 'Sesli/Asistan komutu ile eklendi',
          dueDate: actionObj.date || NexusDateUtil.isoDateOffset(0),
          dueTime: actionObj.time || '',
          priority: actionObj.priority || 'medium',
          category: 'Genel',
          recurrence: 'none',
          completed: false
        });
        app.rerenderCurrent();
        return `Görev eklendi: "${actionObj.title}"`;
      }
      case 'add_event': {
        await NexusDB.add('events', {
          title: actionObj.title || 'Etkinlik',
          date: actionObj.date || NexusDateUtil.isoDateOffset(0),
          startTime: actionObj.time || '10:00',
          endTime: '',
          category: 'Kişisel',
          color: '#06b6d4',
          location: actionObj.location || '',
          description: 'Asistan ile eklendi'
        });
        app.rerenderCurrent();
        return `Takvime eklendi: "${actionObj.title}" (${app.formatShortDateTR(actionObj.date || NexusDateUtil.isoDateOffset(0))})`;
      }
      case 'add_transaction': {
        const txType = actionObj.txType === 'income' ? 'income' : 'expense';
        await NexusDB.add('transactions', {
          type: txType,
          title: actionObj.title || (txType === 'income' ? 'Gelir' : 'Harcama'),
          amount: Number(actionObj.amount) || 0,
          category: actionObj.category || (txType === 'income' ? 'Diğer' : 'Market & Gıda'),
          paymentMethod: 'Kredi Kartı',
          date: NexusDateUtil.isoDateOffset(0),
          note: 'Sesli komut'
        });
        app.rerenderCurrent();
        return `${txType === 'income' ? 'Gelir' : 'Gider'} kaydedildi: ${app.formatMoney(actionObj.amount)} (${actionObj.title})`;
      }
      case 'add_note': {
        await NexusDB.add('notes', {
          title: actionObj.title || 'Hızlı Sesli Not',
          content: actionObj.content || actionObj.title,
          category: 'Sesli Not',
          tags: ['asistan'],
          pinned: false,
          color: '#8b5cf6'
        });
        app.rerenderCurrent();
        return `Not kaydedildi: "${actionObj.title}"`;
      }
      case 'set_city': {
        const prov = (global.TR_PROVINCES || []).find((p) =>
          p.name.toLocaleLowerCase('tr') === (actionObj.city || '').toLocaleLowerCase('tr')
        );
        if (prov) {
          SettingsStore.set({ city: prov.name, latitude: prov.lat, longitude: prov.lon });
          localStorage.removeItem('nexus_weather_cache_v1');
          app.rerenderCurrent();
          return `Şehir ${prov.name} olarak güncellendi.`;
        }
        return null;
      }
      case 'set_mode': {
        const mode = actionObj.mode === 'light' ? 'light' : 'dark';
        SettingsStore.set({ colorMode: mode });
        app.applyTheme();
        return mode === 'light' ? 'Açık moda geçildi.' : 'Koyu moda geçildi.';
      }
      default:
        return null;
    }
  }

  /* ---------------- Yerel Doğal Dil Ayrıştırıcı (API Key Yoksa) ---------------- */
  function parseLocalTurkishCommand(text) {
    const lower = text.toLocaleLowerCase('tr').trim();
    const today = NexusDateUtil.isoDateOffset(0);
    const tomorrow = NexusDateUtil.isoDateOffset(1);
    const targetDate = lower.includes('yarın') ? tomorrow : today;
    const timeMatch = lower.match(/(\d{1,2})[:.](\d{2})/);
    const timeStr = timeMatch ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}` : '';

    // Tema modu
    if (lower.includes('açık mod') || lower.includes('beyaz mod') || lower.includes('gündüz mod')) {
      return { action: { type: 'set_mode', mode: 'light' } };
    }
    if (lower.includes('koyu mod') || lower.includes('karanlık mod') || lower.includes('gece mod')) {
      return { action: { type: 'set_mode', mode: 'dark' } };
    }

    // Sayfa yönlendirme
    const navMap = [
      [['finans', 'bütçe', 'harcama', 'gelir'], 'finance'],
      [['görev', 'yapılacak'], 'tasks'],
      [['takvim', 'ajanda'], 'calendar'],
      [['ev', 'alışveriş', 'envanter'], 'home'],
      [['araç', 'araba', 'plaka'], 'vehicle'],
      [['notlar', 'not'], 'notes'],
      [['ağ', 'wifi', 'cihaz'], 'network'],
      [['ayar', 'yedek'], 'settings'],
      [['ana sayfa', 'panel', 'özet'], 'dashboard']
    ];
    if (lower.includes('aç') || lower.includes('git') || lower.includes('göster')) {
      for (const [keys, route] of navMap) {
        if (keys.some((k) => lower.includes(k)) && !lower.includes('ekle')) {
          return { action: { type: 'navigate', route } };
        }
      }
    }

    // İl hava durumu
    if (global.TR_PROVINCES) {
      const matchedProv = global.TR_PROVINCES.find((p) => lower.includes(p.name.toLocaleLowerCase('tr')));
      if (matchedProv && (lower.includes('hava') || lower.includes('şehir') || lower.includes('il') || lower.includes('göster'))) {
        return { action: { type: 'set_city', city: matchedProv.name } };
      }
    }

    // Finans (tutar varsa)
    const moneyMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:tl|lira|₺|dolar|euro)/i);
    if (moneyMatch) {
      const amt = Number(moneyMatch[1].replace(',', '.'));
      const isInc = lower.includes('gelir') || lower.includes('maaş') || lower.includes('kazanç');
      const cleanedTitle = text.replace(moneyMatch[0], '').replace(/(gideri?|geliri?|harcaması|ekle|kaydet)/gi, '').trim() || (isInc ? 'Gelir' : 'Harcama');
      return { action: { type: 'add_transaction', txType: isInc ? 'income' : 'expense', amount: amt, title: cleanedTitle } };
    }

    // Etkinlik / Takvim
    if (lower.includes('toplantı') || lower.includes('randevu') || lower.includes('etkinlik') || lower.includes('takvim')) {
      const title = text.replace(/(yarın[ae]?|bugün[e]?|takvime|etkinlik|ekle|saat\s*\d{1,2}[:.]\d{2})/gi, '').trim() || 'Etkinlik';
      return { action: { type: 'add_event', title, date: targetDate, time: timeStr || '10:00' } };
    }

    // Not
    if (lower.includes('not al') || lower.includes('not ekle')) {
      const content = text.replace(/(not al|not ekle|notu ekle)/gi, '').trim() || text;
      return { action: { type: 'add_note', title: content.slice(0, 42), content } };
    }

    // Görev
    if (lower.includes('görev') || lower.includes('ekle') || lower.includes('hatırlat')) {
      const title = text.replace(/(görev[i]?|ekle|hatırlat|yarın[ae]?|bugün[e]?)/gi, '').trim() || text;
      return { action: { type: 'add_task', title, date: targetDate, time: timeStr } };
    }

    return null;
  }

  /* ---------------- Gemini API Çağrısı ---------------- */
  async function askGemini(promptText) {
    const apiKey = (SettingsStore.get('geminiApiKey') || '').trim();
    const model = SettingsStore.get('geminiModel') || 'gemini-2.5-flash';
    if (!apiKey) return null;

    const today = NexusDateUtil.isoDateOffset(0);
    const sysInstruction = `Sen NEXUS Personal Life Dashboard uygulamasının sesli asistanısın. Bugünün tarihi: ${today}.
Kullanıcı Türkçe bir komut veya soru gönderdi. Yanıtını SADECE geçerli bir JSON objesi olarak ver:
{
  "reply": "Kullanıcıya kısa, samimi Türkçe yanıt",
  "action": null veya şunlardan biri:
    {"type":"navigate","route":"dashboard|finance|tasks|calendar|home|vehicle|notes|network|settings"}
    {"type":"add_task","title":"...","date":"YYYY-MM-DD","time":"HH:MM","priority":"low|medium|high"}
    {"type":"add_event","title":"...","date":"YYYY-MM-DD","time":"HH:MM","location":"..."}
    {"type":"add_transaction","txType":"income|expense","amount":100,"title":"...","category":"..."}
    {"type":"add_note","title":"...","content":"..."}
    {"type":"set_city","city":"İl Adı"}
    {"type":"set_mode","mode":"dark|light"}
}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${sysInstruction}\n\nKullanıcı: ${promptText}` }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.3 }
      })
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Gemini API (${res.status}): ${errBody.slice(0, 120)}`);
    }
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    return JSON.parse(raw);
  }

  async function processPrompt(text, { voiceReply = false } = {}) {
    const clean = (text || '').trim();
    if (!clean) return;
    chatHistory.push({ role: 'user', text: clean });

    let replyText = '';
    const hasKey = Boolean((SettingsStore.get('geminiApiKey') || '').trim());

    if (hasKey) {
      try {
        const ai = await askGemini(clean);
        let actionResult = null;
        if (ai?.action) actionResult = await executeAction(ai.action);
        replyText = ai?.reply || actionResult || 'Komut işlendi.';
      } catch (err) {
        const local = parseLocalTurkishCommand(clean);
        if (local?.action) {
          const resMsg = await executeAction(local.action);
          replyText = `${resMsg} (Gemini API hatası nedeniyle yerel motor kullanıldı)`;
        } else {
          replyText = `Gemini bağlantı hatası: ${err.message}`;
        }
      }
    } else {
      const local = parseLocalTurkishCommand(clean);
      if (local?.action) {
        replyText = (await executeAction(local.action)) || 'İşlem tamamlandı.';
      } else {
        replyText = 'Komutu yerel motorla eşleştiremedim. "500 TL market gideri ekle", "Yarına toplantı ekle", "İzmir hava durumu" gibi komutlar deneyebilir veya Ayarlar\'dan Gemini API anahtarınızı ekleyerek tam yapay zeka sohbetini açabilirsiniz.';
      }
    }

    chatHistory.push({ role: 'assistant', text: replyText });
    if (voiceReply) speak(replyText);
    return replyText;
  }

  /* ---------------- Sesli Dinleme (Web Speech API) ---------------- */
  function startVoiceInput(onTranscript, onStateChange) {
    const SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition;
    if (!SpeechRec) {
      global.NexusApp.toast('Tarayıcınız sesli tanımayı (Web Speech API) desteklemiyor. Chrome/Edge önerilir.', 'warning', 4500);
      return;
    }
    if (isListening && recognition) {
      recognition.stop();
      return;
    }

    recognition = new SpeechRec();
    recognition.lang = 'tr-TR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListening = true;
      onStateChange?.(true);
    };
    recognition.onend = () => {
      isListening = false;
      onStateChange?.(false);
    };
    recognition.onerror = (e) => {
      isListening = false;
      onStateChange?.(false);
      if (e.error !== 'no-speech') {
        global.NexusApp.toast(`Mikrofon hatası: ${e.error}`, 'error');
      }
    };
    recognition.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) onTranscript?.(transcript);
    };
    recognition.start();
  }

  /* ---------------- Asistan Modalı ---------------- */
  function openAssistantModal() {
    const app = global.NexusApp;
    const hasKey = Boolean((SettingsStore.get('geminiApiKey') || '').trim());

    const renderMessages = () => chatHistory.map((m) => `
      <div class="ai-msg ${m.role}">${app.esc(m.text)}</div>
    `).join('');

    app.openModal({
      title: 'Gemini Sesli Asistan',
      size: 'lg',
      bodyHtml: `
        <div class="flex items-center justify-between gap-2 mb-3 flex-wrap">
          <span class="badge ${hasKey ? 'emerald' : 'amber'}">
            <i data-lucide="sparkles" style="width:12px;height:12px;"></i>
            ${hasKey ? 'Gemini API Bağlı' : 'Yerel Akıllı Mod (API Key opsiyonel)'}
          </span>
          <button class="btn btn-sm" type="button" id="aiGoSettingsBtn">API Anahtarı Ayarla</button>
        </div>
        <div class="ai-chat-log mb-3" id="aiChatLog">${renderMessages()}</div>
        <form id="aiPromptForm" class="flex gap-2">
          <button class="icon-btn voice-pulse" type="button" id="aiMicBtn" title="Sesle konuş (tr-TR)">
            <i data-lucide="mic"></i>
          </button>
          <input class="input" id="aiPromptInput" placeholder="Komut yazın veya mikrofona tıklayıp konuşun..." required />
          <button class="btn btn-primary" type="submit" id="aiSendBtn"><i data-lucide="send"></i></button>
        </form>
      `,
      onOpen: (el) => {
        const logEl = el.querySelector('#aiChatLog');
        const inputEl = el.querySelector('#aiPromptInput');
        const micBtn = el.querySelector('#aiMicBtn');
        logEl.scrollTop = logEl.scrollHeight;

        el.querySelector('#aiGoSettingsBtn').onclick = () => {
          app.closeModal();
          app.navigate('settings');
        };

        const submitText = async (txt, isVoice = false) => {
          if (!txt.trim()) return;
          inputEl.value = '';
          await processPrompt(txt, { voiceReply: isVoice });
          logEl.innerHTML = renderMessages();
          logEl.scrollTop = logEl.scrollHeight;
        };

        el.querySelector('#aiPromptForm').onsubmit = (e) => {
          e.preventDefault();
          submitText(inputEl.value, false);
        };

        micBtn.onclick = () => {
          startVoiceInput(
            (transcript) => submitText(transcript, true),
            (listening) => micBtn.classList.toggle('listening', listening)
          );
        };
      }
    });
  }

  global.NexusAssistant = { openAssistantModal, processPrompt, startVoiceInput };
})(window);
