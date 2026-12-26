(function () {
  'use strict';

  const STORAGE_BOSSES = 'l2rb_bosses_v1';
  const STORAGE_SETTINGS = 'l2rb_settings_v1';
  const STORAGE_FIRED = 'l2rb_fired_v1';
  const BASE_TITLE = 'L2 RB Tracker — Upozornění na Raid Bossy';

  const DEFAULT_SETTINGS = {
    offsets: [15, 5, 1, 0],
    soundStyle: 'chime',
    volume: 70,
    browserNotif: true,
    tabTitle: true,
  };

  let bosses = loadJson(STORAGE_BOSSES, []);
  let settings = { ...DEFAULT_SETTINGS, ...loadJson(STORAGE_SETTINGS, {}) };
  let firedAlerts = loadJson(STORAGE_FIRED, {}); // { "id|startAt|offset": true }

  const CATEGORY_ORDER = [
    'Epic',
    'Sub & Nobl',
    'Alliance',
    '80 lvl+',
    '70 lvl+',
    '60 lvl+',
    '50 lvl+',
    '20-40 lvl+',
    'Ostatní',
  ];

  let activeFilter = 'all';
  let activeCategory = 'all';
  let groupByCategory = false;
  let searchQuery = '';
  let parsedDraft = [];
  let loadedImage = null; // HTMLImageElement
  let imageCapturedAt = null; // Date
  let cropRect = null; // { x, y, w, h } in natural image pixels
  let previewView = 'original'; // 'original' | 'processed'
  let isOcrRunning = false;

  // Drag-crop state
  let isDraggingCrop = false;
  let dragStart = null; // { x, y } in natural coords

  const el = {
    liveClock: $('liveClock'),
    btnDbConfig: $('btnDbConfig'),
    btnNotifyPerm: $('btnNotifyPerm'),
    btnOpenSettings: $('btnOpenSettings'),

    heroSection: $('heroSection'),
    heroEmpty: $('heroEmpty'),
    heroActive: $('heroActive'),
    heroStatusBadge: $('heroStatusBadge'),
    heroTimeMeta: $('heroTimeMeta'),
    heroBossName: $('heroBossName'),
    heroBossNote: $('heroBossNote'),
    heroCountdownLabel: $('heroCountdownLabel'),
    heroCountdown: $('heroCountdown'),
    heroQueue: $('heroQueue'),
    btnHeroAlive: $('btnHeroAlive'),
    btnHeroMute: $('btnHeroMute'),
    btnHeroTest: $('btnHeroTest'),
    btnLoadDemo: $('btnLoadDemo'),
    btnAddManualHero: $('btnAddManualHero'),

    dropZone: $('dropZone'),
    fileInput: $('fileInput'),
    btnPickFile: $('btnPickFile'),
    btnToggleTextPaste: $('btnToggleTextPaste'),
    manualTextBox: $('manualTextBox'),
    rawTextInput: $('rawTextInput'),
    btnParseRawText: $('btnParseRawText'),
    btnClearRawText: $('btnClearRawText'),

    imageWorkspace: $('imageWorkspace'),
    previewCanvas: $('previewCanvas'),
    processedCanvas: $('processedCanvas'),
    cropHint: $('cropHint'),
    btnResetCrop: $('btnResetCrop'),
    btnRemoveImage: $('btnRemoveImage'),
    ocrPreset: $('ocrPreset'),
    ocrThreshold: $('ocrThreshold'),
    ocrThresholdVal: $('ocrThresholdVal'),
    ocrLang: $('ocrLang'),
    scanCategory: $('scanCategory'),
    serverOffsetSelect: $('serverOffsetSelect'),
    btnRunOcr: $('btnRunOcr'),
    capturedTimeLabel: $('capturedTimeLabel'),
    ocrProgress: $('ocrProgress'),
    ocrStatusText: $('ocrStatusText'),
    ocrPercent: $('ocrPercent'),
    ocrProgressBar: $('ocrProgressBar'),

    parsedPreview: $('parsedPreview'),
    parsedCountBadge: $('parsedCountBadge'),
    serverTimeBanner: $('serverTimeBanner'),
    btnToggleRawOcr: $('btnToggleRawOcr'),
    rawOcrDebug: $('rawOcrDebug'),
    rawOcrTextarea: $('rawOcrTextarea'),
    btnReparseRawOcr: $('btnReparseRawOcr'),
    parsedRows: $('parsedRows'),
    btnDiscardParsed: $('btnDiscardParsed'),
    btnApplyParsed: $('btnApplyParsed'),

    bossCountBadge: $('bossCountBadge'),
    btnToggleGroup: $('btnToggleGroup'),
    btnAddManual: $('btnAddManual'),
    catTabs: $('catTabs'),
    searchInput: $('searchInput'),
    filterPills: $('filterPills'),
    bossList: $('bossList'),
    btnExportJson: $('btnExportJson'),
    btnImportJson: $('btnImportJson'),
    importJsonInput: $('importJsonInput'),
    btnClearAll: $('btnClearAll'),

    bossModal: $('bossModal'),
    bossModalTitle: $('bossModalTitle'),
    bossForm: $('bossForm'),
    editBossId: $('editBossId'),
    bossNameInput: $('bossNameInput'),
    bossCategoryInput: $('bossCategoryInput'),
    bossTypeInput: $('bossTypeInput'),
    bossNoteInput: $('bossNoteInput'),
    bossStartGroup: $('bossStartGroup'),
    bossStartInput: $('bossStartInput'),
    bossEndGroup: $('bossEndGroup'),
    bossEndInput: $('bossEndInput'),
    bossNotifyInput: $('bossNotifyInput'),
    btnCloseBossModal: $('btnCloseBossModal'),
    btnCancelBossModal: $('btnCancelBossModal'),

    settingsModal: $('settingsModal'),
    btnCloseSettings: $('btnCloseSettings'),
    btnSaveSettings: $('btnSaveSettings'),
    btnTestAlertSettings: $('btnTestAlertSettings'),
    alertOffsetsGrid: $('alertOffsetsGrid'),
    soundStyleSelect: $('soundStyleSelect'),
    volumeSlider: $('volumeSlider'),
    volumeVal: $('volumeVal'),
    autoBrowserNotif: $('autoBrowserNotif'),
    autoTabTitle: $('autoTabTitle'),

    dbModal: $('dbModal'),
    btnCloseDbModal: $('btnCloseDbModal'),
    dbForm: $('dbForm'),
    dbUrlInput: $('dbUrlInput'),
    dbKeyInput: $('dbKeyInput'),
    dbRoomInput: $('dbRoomInput'),
    dbStatusMsg: $('dbStatusMsg'),
    btnClearDbConfig: $('btnClearDbConfig'),
    btnSyncNow: $('btnSyncNow'),
  };

  let currentHeroBossId = null;
  let isSyncingDb = false;

  function $(id) {
    return document.getElementById(id);
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveBosses() {
    localStorage.setItem(STORAGE_BOSSES, JSON.stringify(bosses));
  }

  function updateDbButton() {
    const cfg = window.L2Db ? L2Db.getConfig() : { isConfigured: false };
    if (cfg.isConfigured) {
      el.btnDbConfig.textContent = `☁ Sdílená DB (${cfg.roomId})`;
      el.btnDbConfig.classList.remove('btn-ghost');
      el.btnDbConfig.classList.add('btn-emerald');
    } else {
      el.btnDbConfig.textContent = '☁ Lokální režim';
      el.btnDbConfig.classList.remove('btn-emerald');
      el.btnDbConfig.classList.add('btn-ghost');
    }
  }

  async function syncFromDb(silent) {
    if (!window.L2Db || !L2Db.getConfig().isConfigured || isSyncingDb) return;
    isSyncingDb = true;
    try {
      const remote = await L2Db.fetchBosses();
      // Preserve per-user mute preference (notify) from localStorage if boss exists locally
      const localMute = new Map(bosses.map((b) => [b.id, b.notify]));
      bosses = remote.map((b) => ({
        ...b,
        notify: localMute.has(b.id) ? localMute.get(b.id) : b.notify,
      }));
      saveBosses();
      tick();
      if (!silent) {
        L2Notify.showToast('Synchronizováno', `Načteno ${bosses.length} RB ze sdílené databáze.`, 'success');
      }
    } catch (err) {
      if (!silent) {
        L2Notify.showToast('Chyba databáze', err.message || 'Nepodařilo se spojit se Supabase.', 'error');
      }
    } finally {
      isSyncingDb = false;
    }
  }

  async function dbUpsertList(list) {
    if (!window.L2Db || !L2Db.getConfig().isConfigured || !list.length) return;
    try {
      await L2Db.upsertBosses(list);
    } catch (err) {
      L2Notify.showToast('Chyba ukládání do DB', err.message || 'Změna se uložila jen lokálně.', 'error');
    }
  }

  async function dbDeleteOne(id) {
    if (!window.L2Db || !L2Db.getConfig().isConfigured) return;
    try {
      await L2Db.deleteBoss(id);
    } catch (err) {
      L2Notify.showToast('Chyba mazání v DB', err.message || 'Nepodařilo se smazat z DB.', 'error');
    }
  }

  async function dbClearAll() {
    if (!window.L2Db || !L2Db.getConfig().isConfigured) return;
    try {
      await L2Db.clearRoom();
    } catch (err) {
      L2Notify.showToast('Chyba mazání DB', err.message || 'Nepodařilo se vyčistit databázi.', 'error');
    }
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
  }

  function saveFired() {
    localStorage.setItem(STORAGE_FIRED, JSON.stringify(firedAlerts));
  }

  function uid() {
    return 'rb_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function formatClock(date) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  function formatDuration(ms) {
    const abs = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(abs / 86400);
    const h = Math.floor((abs % 86400) / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const s = abs % 60;
    if (d > 0) return `${d}d ${pad(h)}:${pad(m)}:${pad(s)}`;
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  }

  function formatShortDuration(ms) {
    const abs = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(abs / 86400);
    const h = Math.floor((abs % 86400) / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const s = abs % 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
    return `${pad(m)}:${pad(s)}`;
  }

  function formatTargetTime(ts, nowMs) {
    if (!ts) return '—';
    const d = new Date(ts);
    const now = new Date(nowMs);
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    const tom = new Date(now);
    tom.setDate(tom.getDate() + 1);
    const isTomorrow =
      d.getFullYear() === tom.getFullYear() &&
      d.getMonth() === tom.getMonth() &&
      d.getDate() === tom.getDate();
    const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}${d.getSeconds() ? ':' + pad(d.getSeconds()) : ''}`;
    if (sameDay) return `Dnes ${hm}`;
    if (isTomorrow) return `Zítra ${hm}`;
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}. ${hm}`;
  }

  function toDatetimeLocalValue(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return (
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
      `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    );
  }

  function fromDatetimeLocalValue(val) {
    if (!val) return null;
    const t = new Date(val).getTime();
    return Number.isFinite(t) ? t : null;
  }

  function getBossState(boss, nowMs) {
    if (boss.type === 'alive') {
      return {
        status: 'alive',
        label: 'Živý',
        pillClass: 'pill-emerald',
        sortBucket: 2,
        sortKey: boss.updatedAt || 0,
        countdownMs: 0,
        countdownText: 'ALIVE',
        countdownSub: 'Připraven k lovu',
        metaText: 'Naposledy aktualizováno ' + formatTargetTime(boss.updatedAt || nowMs, nowMs),
      };
    }

    if (boss.type === 'dead' || !boss.startAt) {
      return {
        status: 'past',
        label: 'Bez času',
        pillClass: 'pill-info',
        sortBucket: 4,
        sortKey: 0,
        countdownMs: 0,
        countdownText: '—',
        countdownSub: 'Čas neznámý',
        metaText: 'Zatím bez času spawnu',
      };
    }

    if (boss.type === 'window') {
      const start = boss.startAt;
      const end = boss.endAt || start + 3600000;
      const diffStart = start - nowMs;
      const diffEnd = end - nowMs;

      if (diffStart > 0) {
        const soon = diffStart <= 15 * 60 * 1000;
        return {
          status: soon ? 'soon' : 'upcoming',
          label: soon ? 'Brzy okno' : 'Čeká na okno',
          pillClass: soon ? 'pill-amber' : 'pill-gold',
          sortBucket: 0,
          sortKey: start,
          countdownMs: diffStart,
          countdownText: formatDuration(diffStart),
          countdownSub: 'do začátku okna',
          metaText: `${formatTargetTime(start, nowMs)} – ${pad(new Date(end).getHours())}:${pad(new Date(end).getMinutes())}`,
        };
      }

      if (diffEnd > 0) {
        return {
          status: 'window',
          label: 'Aktivní okno',
          pillClass: 'pill-danger',
          sortBucket: 1,
          sortKey: end,
          countdownMs: diffEnd,
          countdownText: formatDuration(diffEnd),
          countdownSub: 'zbývá do konce okna',
          metaText: `Okno běží do ${formatTargetTime(end, nowMs)}`,
        };
      }

      return {
        status: 'past',
        label: 'Okno skončilo',
        pillClass: 'pill-info',
        sortBucket: 3,
        sortKey: -end,
        countdownMs: diffEnd,
        countdownText: 'PROŠLO',
        countdownSub: 'Před ' + formatShortDuration(-diffEnd),
        metaText: `Skončilo ${formatTargetTime(end, nowMs)}`,
      };
    }

    // Exact / countdown converted to exact startAt
    const diff = boss.startAt - nowMs;
    if (diff > 0) {
      const soon = diff <= 15 * 60 * 1000;
      return {
        status: soon ? 'soon' : 'upcoming',
        label: soon ? 'Brzy spawn' : 'Čeká',
        pillClass: soon ? 'pill-amber' : 'pill-gold',
        sortBucket: 0,
        sortKey: boss.startAt,
        countdownMs: diff,
        countdownText: formatDuration(diff),
        countdownSub: 'do spawnu',
        metaText: formatTargetTime(boss.startAt, nowMs),
      };
    }

    // Within 20 minutes after spawn -> treat as freshly spawned / active!
    if (diff > -20 * 60 * 1000) {
      return {
        status: 'alive',
        label: 'Právě spawnut!',
        pillClass: 'pill-emerald',
        sortBucket: 1,
        sortKey: -boss.startAt,
        countdownMs: diff,
        countdownText: 'SPAWN',
        countdownSub: 'před ' + formatShortDuration(-diff),
        metaText: `Spawn byl ${formatTargetTime(boss.startAt, nowMs)}`,
      };
    }

    return {
      status: 'past',
      label: 'Prošlo',
      pillClass: 'pill-info',
      sortBucket: 3,
      sortKey: -boss.startAt,
      countdownMs: diff,
      countdownText: 'PROŠLO',
      countdownSub: 'před ' + formatShortDuration(-diff),
      metaText: formatTargetTime(boss.startAt, nowMs),
    };
  }

  function sortBosses(list, nowMs) {
    return list
      .map((boss) => ({ boss, state: getBossState(boss, nowMs) }))
      .sort((a, b) => {
        if (a.state.sortBucket !== b.state.sortBucket) {
          return a.state.sortBucket - b.state.sortBucket;
        }
        return a.state.sortKey - b.state.sortKey;
      });
  }

  /* ================= RENDERING ================= */

  function updateNotifyButton() {
    const perm = L2Notify.getPermission();
    if (perm === 'granted') {
      el.btnNotifyPerm.textContent = '🔔 Upozornění aktivní';
      el.btnNotifyPerm.classList.remove('btn-secondary');
      el.btnNotifyPerm.classList.add('btn-emerald');
    } else if (perm === 'denied') {
      el.btnNotifyPerm.textContent = '🔕 Blokováno v prohlížeči';
      el.btnNotifyPerm.classList.remove('btn-emerald');
      el.btnNotifyPerm.classList.add('btn-secondary');
    } else if (perm === 'unsupported') {
      el.btnNotifyPerm.textContent = '🔊 Jen zvukové alerty';
    } else {
      el.btnNotifyPerm.textContent = '🔔 Povolit upozornění';
      el.btnNotifyPerm.classList.remove('btn-emerald');
      el.btnNotifyPerm.classList.add('btn-secondary');
    }
  }

  function renderHero(sorted, nowMs) {
    el.heroSection.classList.remove('state-soon', 'state-window', 'state-alive');

    if (!sorted.length) {
      currentHeroBossId = null;
      el.heroEmpty.classList.remove('hidden');
      el.heroActive.classList.add('hidden');
      el.heroQueue.classList.add('hidden');
      if (settings.tabTitle) document.title = BASE_TITLE;
      return;
    }

    // Prefer upcoming (bucket 0), then active window/fresh spawn (bucket 1), then alive (2), else first
    const heroEntry = sorted[0];
    const { boss, state } = heroEntry;
    currentHeroBossId = boss.id;

    el.heroEmpty.classList.add('hidden');
    el.heroActive.classList.remove('hidden');

    if (state.status === 'soon') el.heroSection.classList.add('state-soon');
    else if (state.status === 'window') el.heroSection.classList.add('state-window');
    else if (state.status === 'alive') el.heroSection.classList.add('state-alive');

    el.heroStatusBadge.className = `pill ${state.pillClass}`;
    el.heroStatusBadge.textContent =
      state.sortBucket === 0
        ? state.status === 'soon'
          ? 'BRZY SPAWN'
          : 'NEJBLIŽŠÍ SPAWN'
        : state.label.toUpperCase();

    el.heroTimeMeta.textContent = state.metaText;
    el.heroBossName.textContent = boss.name;
    el.heroBossNote.textContent = boss.note || (boss.notify === false ? 'Upozornění pro toto RB je ztlumené' : '');
    el.heroCountdownLabel.textContent = state.countdownSub || 'Stav';
    el.heroCountdown.textContent = state.countdownText;
    el.btnHeroMute.textContent = boss.notify === false ? '🔕 Ztlumeno' : '🔔 Alert';
    el.btnHeroAlive.classList.toggle('hidden', boss.type === 'alive');

    // Runner-up queue chips (up to 4 next upcoming/window bosses)
    const queue = sorted.slice(1).filter((e) => e.state.sortBucket <= 1).slice(0, 4);
    if (queue.length) {
      el.heroQueue.classList.remove('hidden');
      el.heroQueue.innerHTML = `<span class="queue-label">Další:</span>` + queue
        .map(
          ({ boss: qb, state: qs }) =>
            `<div class="queue-chip"><strong>${escapeHtml(qb.name)}</strong><span>${escapeHtml(
              qs.status === 'window' ? 'OKNO ' + formatShortDuration(qs.countdownMs) : qs.countdownText
            )}</span></div>`
        )
        .join('');
    } else {
      el.heroQueue.classList.add('hidden');
    }

    // Update browser tab title
    if (settings.tabTitle) {
      if (state.sortBucket === 0) {
        document.title = `(${formatShortDuration(state.countdownMs)}) ${boss.name} | L2 RB`;
      } else if (state.status === 'window') {
        document.title = `[OKNO] ${boss.name} | L2 RB`;
      } else {
        document.title = BASE_TITLE;
      }
    } else {
      document.title = BASE_TITLE;
    }
  }

  function getBossCategory(boss) {
    return boss.category || 'Ostatní';
  }

  function renderCategoryTabs() {
    if (!bosses.length) {
      el.catTabs.innerHTML = '';
      return;
    }
    const counts = new Map();
    for (const b of bosses) {
      const cat = getBossCategory(b);
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }

    const tabs = [{ key: 'all', label: 'Vše', count: bosses.length }];
    for (const cat of CATEGORY_ORDER) {
      if (counts.has(cat)) {
        tabs.push({ key: cat, label: cat, count: counts.get(cat) });
      }
    }
    for (const [cat, cnt] of counts.entries()) {
      if (!CATEGORY_ORDER.includes(cat)) {
        tabs.push({ key: cat, label: cat, count: cnt });
      }
    }

    if (activeCategory !== 'all' && !counts.has(activeCategory)) {
      activeCategory = 'all';
    }

    el.catTabs.innerHTML = tabs
      .map(
        (t) =>
          `<button type="button" class="cat-tab ${activeCategory === t.key ? 'active' : ''}" data-cat="${escapeHtml(t.key)}">${escapeHtml(t.label)} <span class="cat-tab-count">(${t.count})</span></button>`
      )
      .join('');
  }

  function renderBossRow({ boss, state }) {
    const muted = boss.notify === false;
    const notePart = boss.note ? ` • ${escapeHtml(boss.note)}` : '';
    const catPill = boss.category && !groupByCategory
      ? `<span class="pill pill-cat">${escapeHtml(boss.category)}</span>`
      : '';
    return `
      <div class="boss-item status-${state.status}" data-id="${boss.id}">
        <div class="boss-stripe"></div>
        <div class="boss-info">
          <div class="boss-name-row">
            <span class="boss-name">${escapeHtml(boss.name)}</span>
            ${catPill}
            <span class="pill ${state.pillClass}">${escapeHtml(state.label)}</span>
          </div>
          <div class="boss-meta">${escapeHtml(state.metaText)}${notePart}</div>
        </div>
        <div class="boss-timer-col">
          <div class="boss-countdown">${escapeHtml(state.countdownText)}</div>
          <div class="boss-timer-sub">${escapeHtml(state.countdownSub)}</div>
        </div>
        <div class="boss-actions">
          <button class="btn-icon ${muted ? 'muted' : ''}" data-action="toggle-notify" title="${muted ? 'Zapnout upozornění' : 'Ztlumit upozornění'}">${muted ? '🔕' : '🔔'}</button>
          <button class="btn-icon" data-action="edit" title="Upravit RB">✎</button>
          <button class="btn-icon danger" data-action="delete" title="Smazat RB">🗑</button>
        </div>
      </div>
    `;
  }

  function renderList(sorted) {
    el.bossCountBadge.textContent = String(bosses.length);
    renderCategoryTabs();
    const q = searchQuery.trim().toLowerCase();

    const filtered = sorted.filter(({ boss, state }) => {
      if (q && !boss.name.toLowerCase().includes(q) && !(boss.note || '').toLowerCase().includes(q) && !(boss.category || '').toLowerCase().includes(q)) {
        return false;
      }
      if (activeCategory !== 'all' && getBossCategory(boss) !== activeCategory) {
        return false;
      }
      if (activeFilter === 'upcoming') return state.sortBucket === 0;
      if (activeFilter === 'window') return state.status === 'window';
      if (activeFilter === 'alive') return state.status === 'alive';
      return true;
    });

    if (!filtered.length) {
      el.bossList.innerHTML = `<div class="boss-empty">${
        bosses.length
          ? 'Tomuto filtru neodpovídá žádné RB.'
          : 'Seznam je prázdný. Nahraj screenshot nebo stiskni <strong>Ctrl+V</strong>.'
      }</div>`;
      return;
    }

    if (groupByCategory && activeCategory === 'all') {
      const groups = new Map();
      for (const entry of filtered) {
        const cat = getBossCategory(entry.boss);
        if (!groups.has(cat)) groups.set(cat, []);
        groups.get(cat).push(entry);
      }

      const orderedKeys = [
        ...CATEGORY_ORDER.filter((c) => groups.has(c)),
        ...[...groups.keys()].filter((c) => !CATEGORY_ORDER.includes(c)),
      ];

      el.bossList.innerHTML = orderedKeys
        .map((cat) => {
          const items = groups.get(cat);
          return `<div class="boss-group-header"><span>${escapeHtml(cat)}</span><span>${items.length} RB</span></div>` +
            items.map(renderBossRow).join('');
        })
        .join('');
      return;
    }

    el.bossList.innerHTML = filtered.map(renderBossRow).join('');
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ================= ALERT ENGINE ================= */

  function checkAlerts(nowMs) {
    if (!settings.offsets || !settings.offsets.length) return;
    let dirty = false;

    for (const boss of bosses) {
      if (boss.notify === false) continue;
      if (boss.type === 'alive' || boss.type === 'dead' || !boss.startAt) continue;

      const targetMs = boss.startAt;
      for (const offsetMin of settings.offsets) {
        const triggerAt = targetMs - offsetMin * 60 * 1000;
        const delta = nowMs - triggerAt;
        // Fire within [0, 90s] window so reopened old tabs don't spam stale alerts
        if (delta >= 0 && delta <= 90 * 1000) {
          const key = `${boss.id}|${targetMs}|${offsetMin}`;
          if (firedAlerts[key]) continue;
          firedAlerts[key] = true;
          dirty = true;

          const isWindow = boss.type === 'window';
          const title =
            offsetMin === 0
              ? `⚔ ${boss.name} — ${isWindow ? 'OTEVŘELO SE OKNO!' : 'PRÁVĚ SE SPAWNUL!'}`
              : `⏰ ${boss.name} za ${offsetMin} min!`;
          const body = isWindow
            ? `Respawn okno: ${formatTargetTime(boss.startAt, nowMs)} – ${pad(new Date(boss.endAt || boss.startAt).getHours())}:${pad(new Date(boss.endAt || boss.startAt).getMinutes())}`
            : `Čas spawnu: ${formatTargetTime(boss.startAt, nowMs)}`;

          L2Notify.playSound(settings.soundStyle, settings.volume);
          L2Notify.showToast(title, body, 'alert');
          if (settings.browserNotif) {
            L2Notify.sendBrowserNotification(title, body);
          }
        }
      }
    }

    if (dirty) saveFired();
  }

  function tick() {
    const nowMs = Date.now();
    el.liveClock.textContent = formatClock(new Date(nowMs));
    const sorted = sortBosses(bosses, nowMs);
    renderHero(sorted, nowMs);
    renderList(sorted);
    checkAlerts(nowMs);
  }

  /* ================= IMAGE & CROP HANDLING ================= */

  function loadImageBlob(blob) {
    if (!blob || !blob.type.startsWith('image/')) {
      L2Notify.showToast('Neplatný soubor', 'Vlož prosím obrázek (PNG, JPG, WebP).', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        loadedImage = img;
        imageCapturedAt = new Date();
        cropRect = null;
        el.capturedTimeLabel.textContent = formatClock(imageCapturedAt);
        el.imageWorkspace.classList.remove('hidden');
        el.btnResetCrop.classList.add('hidden');
        el.cropHint.classList.remove('hidden');
        setPreviewView('original');
        drawOriginalCanvas();
        updateProcessedCanvas();
        L2Notify.showToast(
          'Screenshot načten',
          'Klikni na „Přečíst text ze screenshotu“ (případně nejdřív vyber výřez tabulky).',
          'success'
        );
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(blob);
  }

  function setPreviewView(view) {
    previewView = view;
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
    el.previewCanvas.classList.toggle('hidden', view !== 'original');
    el.processedCanvas.classList.toggle('hidden', view !== 'processed');
    el.cropHint.classList.toggle('hidden', view !== 'original' || !loadedImage);
  }

  function drawOriginalCanvas() {
    if (!loadedImage) return;
    const c = el.previewCanvas;
    c.width = loadedImage.naturalWidth;
    c.height = loadedImage.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(loadedImage, 0, 0);

    if (cropRect && cropRect.w > 4 && cropRect.h > 4) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.rect(0, 0, c.width, c.height);
      ctx.rect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
      ctx.fill('evenodd');

      ctx.strokeStyle = '#f4cf82';
      ctx.lineWidth = Math.max(2, Math.round(c.width / 350));
      ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
      ctx.restore();
    }
  }

  function updateProcessedCanvas() {
    if (!loadedImage) return;
    L2Ocr.preprocessToCanvas(loadedImage, el.processedCanvas, {
      preset: el.ocrPreset.value,
      threshold: Number(el.ocrThreshold.value),
      crop: cropRect && cropRect.w > 10 && cropRect.h > 10 ? cropRect : null,
    });
  }

  function canvasPointToImage(evt) {
    const rect = el.previewCanvas.getBoundingClientRect();
    const scaleX = el.previewCanvas.width / rect.width;
    const scaleY = el.previewCanvas.height / rect.height;
    return {
      x: Math.max(0, Math.min(el.previewCanvas.width, (evt.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(el.previewCanvas.height, (evt.clientY - rect.top) * scaleY)),
    };
  }

  function setupCropEvents() {
    el.previewCanvas.addEventListener('pointerdown', (e) => {
      if (!loadedImage || previewView !== 'original') return;
      el.previewCanvas.setPointerCapture(e.pointerId);
      isDraggingCrop = true;
      dragStart = canvasPointToImage(e);
      cropRect = { x: dragStart.x, y: dragStart.y, w: 0, h: 0 };
      drawOriginalCanvas();
    });

    el.previewCanvas.addEventListener('pointermove', (e) => {
      if (!isDraggingCrop || !dragStart) return;
      const pt = canvasPointToImage(e);
      cropRect = {
        x: Math.min(dragStart.x, pt.x),
        y: Math.min(dragStart.y, pt.y),
        w: Math.abs(pt.x - dragStart.x),
        h: Math.abs(pt.y - dragStart.y),
      };
      drawOriginalCanvas();
    });

    const endDrag = () => {
      if (!isDraggingCrop) return;
      isDraggingCrop = false;
      if (!cropRect || cropRect.w < 16 || cropRect.h < 16) {
        cropRect = null;
        el.btnResetCrop.classList.add('hidden');
      } else {
        el.btnResetCrop.classList.remove('hidden');
      }
      drawOriginalCanvas();
      updateProcessedCanvas();
    };

    el.previewCanvas.addEventListener('pointerup', endDrag);
    el.previewCanvas.addEventListener('pointercancel', endDrag);
  }

  async function runOcr() {
    if (!loadedImage || isOcrRunning) return;
    isOcrRunning = true;
    el.btnRunOcr.disabled = true;
    el.ocrProgress.classList.remove('hidden');
    updateProcessedCanvas();

    try {
      const text = await L2Ocr.recognizeCanvas(el.processedCanvas, el.ocrLang.value, ({ status, progress }) => {
        el.ocrStatusText.textContent = status;
        const pct = Math.round(progress * 100);
        el.ocrPercent.textContent = `${pct}%`;
        el.ocrProgressBar.style.width = `${pct}%`;
      });

      el.rawOcrTextarea.value = text;
      parseAndShowPreview(text, imageCapturedAt || new Date());
    } catch (err) {
      L2Notify.showToast('Chyba OCR', err.message || 'Nepodařilo se přečíst obrázek.', 'error');
    } finally {
      isOcrRunning = false;
      el.btnRunOcr.disabled = false;
      setTimeout(() => {
        if (!isOcrRunning) el.ocrProgress.classList.add('hidden');
      }, 900);
    }
  }

  function parseAndShowPreview(text, refDate) {
    let offsetMin = 0;
    const serverMode = el.serverOffsetSelect.value;
    const detectedServer = L2Parser.extractServerTime(text, refDate);

    if (serverMode === 'auto') {
      if (detectedServer) {
        offsetMin = detectedServer.offsetMinutes;
        if (offsetMin !== 0) {
          const sign = offsetMin > 0 ? '+' : '';
          el.serverTimeBanner.textContent = `🕒 Detekován Server Time (${pad(detectedServer.serverDate.getHours())}:${pad(detectedServer.serverDate.getMinutes())}) — časy automaticky posunuty o ${sign}${offsetMin} min na tvůj místní čas.`;
          el.serverTimeBanner.classList.remove('hidden');
        } else {
          el.serverTimeBanner.textContent = `🕒 Server Time (${pad(detectedServer.serverDate.getHours())}:${pad(detectedServer.serverDate.getMinutes())}) souhlasí s tvým místním časem.`;
          el.serverTimeBanner.classList.remove('hidden');
        }
      } else {
        el.serverTimeBanner.classList.add('hidden');
      }
    } else {
      offsetMin = Number(serverMode) || 0;
      if (offsetMin !== 0) {
        const sign = offsetMin > 0 ? '+' : '';
        el.serverTimeBanner.textContent = `🕒 Ruční posun času serveru: ${sign}${offsetMin} min.`;
        el.serverTimeBanner.classList.remove('hidden');
      } else {
        el.serverTimeBanner.classList.add('hidden');
      }
    }

    parsedDraft = L2Parser.parseText(text, refDate, bosses, {
      serverOffsetMinutes: offsetMin,
      category: el.scanCategory.value,
    });
    el.parsedPreview.classList.remove('hidden');
    renderParsedDraft();
    if (!parsedDraft.length) {
      el.rawOcrDebug.classList.remove('hidden');
      el.btnToggleRawOcr.textContent = 'Skrýt syrový text';
      L2Notify.showToast(
        'Nic nerozpoznáno',
        'Zkus upravit práh ostrosti / přepnout kontrast, nebo vyříznout jen tabulku s RB.',
        'error'
      );
    } else {
      L2Notify.showToast(
        `Nalezeno ${parsedDraft.length} RB`,
        'Zkontroluj časy níže a klikni na „Použít a aktualizovat seznam“.',
        'success'
      );
    }
  }

  function renderParsedDraft() {
    el.parsedCountBadge.textContent = String(parsedDraft.filter((r) => r.selected).length);

    if (!parsedDraft.length) {
      el.parsedRows.innerHTML = `<div class="parsed-empty">V textu se nepodařilo rozpoznat žádné RB s časem. Zkontroluj syrový text nahoře nebo zkus změnit kontrast obrázku.</div>`;
      return;
    }

    el.parsedRows.innerHTML = parsedDraft
      .map((row, idx) => {
        const isUpdate = Boolean(row.matchId);
        const matchBadge = isUpdate
          ? `<span class="pill pill-emerald">Aktualizace: ${escapeHtml(row.matchName)}</span>`
          : `<span class="pill pill-info">Nový RB</span>`;

        const showStart = row.type !== 'alive' && row.type !== 'dead';
        const showEnd = row.type === 'window';

        return `
          <div class="parsed-row ${row.selected ? '' : 'unchecked'}" data-idx="${idx}">
            <input type="checkbox" class="p-check" ${row.selected ? 'checked' : ''} />
            <input type="text" class="input input-sm p-name" value="${escapeHtml(row.name)}" placeholder="Název RB" />
            <select class="select input-sm p-type">
              <option value="exact" ${row.type === 'exact' || row.type === 'countdown' ? 'selected' : ''}>Přesný čas</option>
              <option value="window" ${row.type === 'window' ? 'selected' : ''}>Okno</option>
              <option value="alive" ${row.type === 'alive' ? 'selected' : ''}>Živý</option>
              <option value="dead" ${row.type === 'dead' ? 'selected' : ''}>Mrtvý</option>
            </select>
            ${
              showStart
                ? `<input type="datetime-local" step="1" class="input input-sm p-start" value="${toDatetimeLocalValue(row.startAt)}" />`
                : `<span class="field-label">${row.type === 'alive' ? 'Označit jako živý' : 'Bez času'}</span>`
            }
            <button type="button" class="btn-icon danger p-remove" title="Odstranit řádek">✕</button>
            ${
              showEnd
                ? `<div class="parsed-match-meta">${matchBadge}${row.category ? `<span class="pill pill-cat">${escapeHtml(row.category)}</span>` : ''}${row.note ? `<span>${escapeHtml(row.note)}</span>` : ''}<span>🔔 Alert na 1. čas • Konec okna:</span><input type="datetime-local" step="1" class="input input-sm p-end" style="max-width:210px" value="${toDatetimeLocalValue(row.endAt)}" /></div>`
                : `<div class="parsed-match-meta">${matchBadge}${row.category ? `<span class="pill pill-cat">${escapeHtml(row.category)}</span>` : ''}${row.note ? `<span>${escapeHtml(row.note)}</span>` : ''}<span>Původně: <em>${escapeHtml(row.rawLine)}</em></span></div>`
            }
          </div>
        `;
      })
      .join('');
  }

  function applyParsedDraft() {
    const selected = parsedDraft.filter((r) => r.selected && r.name.trim());
    if (!selected.length) {
      L2Notify.showToast('Nic nevybráno', 'Zaškrtni alespoň jeden řádek k uložení.', 'error');
      return;
    }

    let updatedCount = 0;
    let addedCount = 0;
    const nowMs = Date.now();
    const changed = [];

    for (const row of selected) {
      const normalizedType = row.type === 'countdown' ? 'exact' : row.type;
      const targetId = row.matchId;
      const existing = targetId ? bosses.find((b) => b.id === targetId) : null;

      if (existing) {
        const timeChanged = existing.startAt !== row.startAt || existing.endAt !== row.endAt || existing.type !== normalizedType;
        existing.type = normalizedType;
        existing.startAt = normalizedType === 'alive' || normalizedType === 'dead' ? null : row.startAt;
        existing.endAt = normalizedType === 'window' ? row.endAt : null;
        if (row.note && !existing.note) existing.note = row.note;
        if (row.category) existing.category = row.category;
        existing.updatedAt = nowMs;
        if (timeChanged) {
          // Allow fresh alerts for new schedule
          for (const k of Object.keys(firedAlerts)) {
            if (k.startsWith(existing.id + '|')) delete firedAlerts[k];
          }
        }
        changed.push(existing);
        updatedCount++;
      } else {
        const created = {
          id: uid(),
          name: row.name.trim(),
          category: row.category || '',
          type: normalizedType,
          startAt: normalizedType === 'alive' || normalizedType === 'dead' ? null : row.startAt,
          endAt: normalizedType === 'window' ? row.endAt : null,
          note: row.note || '',
          notify: true,
          updatedAt: nowMs,
        };
        bosses.push(created);
        changed.push(created);
        addedCount++;
      }
    }

    saveBosses();
    saveFired();
    dbUpsertList(changed);
    parsedDraft = [];
    el.parsedPreview.classList.add('hidden');
    tick();

    L2Notify.showToast(
      'Seznam aktualizován',
      `Aktualizováno: ${updatedCount} • Nově přidáno: ${addedCount}`,
      'success'
    );
  }

  /* ================= MODALS ================= */

  function openBossModal(boss) {
    el.bossModalTitle.textContent = boss ? 'Upravit Raid Bosse' : 'Přidat Raid Bosse';
    el.editBossId.value = boss ? boss.id : '';
    el.bossNameInput.value = boss ? boss.name : '';
    el.bossCategoryInput.value = boss ? boss.category || '' : '';
    el.bossTypeInput.value = boss ? boss.type : 'exact';
    el.bossNoteInput.value = boss ? boss.note || '' : '';
    el.bossNotifyInput.checked = boss ? boss.notify !== false : true;

    const defaultStart = Date.now() + 60 * 60 * 1000;
    const defaultEnd = defaultStart + 2 * 60 * 60 * 1000;
    el.bossStartInput.value = toDatetimeLocalValue(boss?.startAt || defaultStart);
    el.bossEndInput.value = toDatetimeLocalValue(boss?.endAt || defaultEnd);

    syncBossModalFields();
    el.bossModal.classList.remove('hidden');
    setTimeout(() => el.bossNameInput.focus(), 40);
  }

  function syncBossModalFields() {
    const t = el.bossTypeInput.value;
    el.bossStartGroup.classList.toggle('hidden', t === 'alive' || t === 'dead');
    el.bossEndGroup.classList.toggle('hidden', t !== 'window');
  }

  function closeBossModal() {
    el.bossModal.classList.add('hidden');
  }

  function openSettingsModal() {
    const offsetInputs = el.alertOffsetsGrid.querySelectorAll('input[type="checkbox"]');
    offsetInputs.forEach((inp) => {
      inp.checked = settings.offsets.includes(Number(inp.value));
    });
    el.soundStyleSelect.value = settings.soundStyle;
    el.volumeSlider.value = String(settings.volume);
    el.volumeVal.textContent = `${settings.volume}%`;
    el.autoBrowserNotif.checked = Boolean(settings.browserNotif);
    el.autoTabTitle.checked = Boolean(settings.tabTitle);
    el.settingsModal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    el.settingsModal.classList.add('hidden');
  }

  function saveSettingsFromModal() {
    const offsets = [];
    el.alertOffsetsGrid.querySelectorAll('input[type="checkbox"]:checked').forEach((inp) => {
      offsets.push(Number(inp.value));
    });
    settings.offsets = offsets.sort((a, b) => b - a);
    settings.soundStyle = el.soundStyleSelect.value;
    settings.volume = Number(el.volumeSlider.value);
    settings.browserNotif = el.autoBrowserNotif.checked;
    settings.tabTitle = el.autoTabTitle.checked;
    saveSettings();
    closeSettingsModal();
    tick();
    L2Notify.showToast('Nastavení uloženo', 'Upozornění se řídí novým nastavením.', 'success');
  }

  function loadDemoData() {
    const now = Date.now();
    const min = 60 * 1000;
    const hr = 60 * min;
    bosses = [
      {
        id: uid(),
        name: 'Orfen',
        type: 'exact',
        startAt: now + 12 * min,
        endAt: null,
        note: 'Lv. 50 • Sea of Spores',
        notify: true,
        updatedAt: now,
      },
      {
        id: uid(),
        name: 'Queen Ant',
        type: 'window',
        startAt: now + 52 * min,
        endAt: now + 2 * hr + 52 * min,
        note: 'Lv. 40 • Ant Nest',
        notify: true,
        updatedAt: now,
      },
      {
        id: uid(),
        name: 'Core',
        type: 'exact',
        startAt: now + 3 * hr + 15 * min,
        endAt: null,
        note: 'Lv. 50 • Cruma Tower',
        notify: true,
        updatedAt: now,
      },
      {
        id: uid(),
        name: 'Baium',
        type: 'window',
        startAt: now - 15 * min,
        endAt: now + 1 * hr + 45 * min,
        note: 'Lv. 75 • Tower of Insolence',
        notify: true,
        updatedAt: now,
      },
      {
        id: uid(),
        name: 'Zaken',
        type: 'alive',
        startAt: null,
        endAt: null,
        note: 'Lv. 60 • Devil’s Isle',
        notify: true,
        updatedAt: now,
      },
    ];
    firedAlerts = {};
    saveBosses();
    saveFired();
    dbUpsertList(bosses);
    tick();
    L2Notify.showToast('Ukázkové RB načteny', 'Vyzkoušej si odpočet, vložení screenshotu přes Ctrl+V i test zvuku.', 'success');
  }

  /* ================= EVENTS ================= */

  function bindEvents() {
    // Global paste (Ctrl+V) anywhere on the page
    document.addEventListener('paste', (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            loadImageBlob(blob);
            return;
          }
        }
      }

      // If user pastes plain text while NOT focused in a form field, offer parsing it
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        const text = e.clipboardData?.getData('text/plain');
        if (text && text.trim().length > 3) {
          el.manualTextBox.classList.remove('hidden');
          el.rawTextInput.value = text;
          parseAndShowPreview(text, new Date());
        }
      }
    });

    // Dropzone click / drag-drop / file picker
    el.btnPickFile.addEventListener('click', (e) => {
      e.stopPropagation();
      el.fileInput.click();
    });
    el.dropZone.addEventListener('click', () => el.fileInput.click());
    el.dropZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.fileInput.click();
      }
    });
    el.fileInput.addEventListener('change', () => {
      const f = el.fileInput.files?.[0];
      if (f) loadImageBlob(f);
      el.fileInput.value = '';
    });

    ['dragenter', 'dragover'].forEach((ev) => {
      el.dropZone.addEventListener(ev, (e) => {
        e.preventDefault();
        el.dropZone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      el.dropZone.addEventListener(ev, (e) => {
        e.preventDefault();
        el.dropZone.classList.remove('dragover');
      });
    });
    el.dropZone.addEventListener('drop', (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) loadImageBlob(f);
    });

    // Manual text toggle
    el.btnToggleTextPaste.addEventListener('click', () => {
      el.manualTextBox.classList.toggle('hidden');
      if (!el.manualTextBox.classList.contains('hidden')) {
        el.rawTextInput.focus();
      }
    });
    el.btnParseRawText.addEventListener('click', () => {
      const text = el.rawTextInput.value;
      el.rawOcrTextarea.value = text;
      parseAndShowPreview(text, new Date());
    });
    el.btnClearRawText.addEventListener('click', () => {
      el.rawTextInput.value = '';
    });

    // Image preview controls
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPreviewView(btn.dataset.view);
        if (btn.dataset.view === 'processed') updateProcessedCanvas();
      });
    });
    el.btnResetCrop.addEventListener('click', () => {
      cropRect = null;
      el.btnResetCrop.classList.add('hidden');
      drawOriginalCanvas();
      updateProcessedCanvas();
    });
    el.btnRemoveImage.addEventListener('click', () => {
      loadedImage = null;
      cropRect = null;
      el.imageWorkspace.classList.add('hidden');
    });
    el.ocrPreset.addEventListener('change', updateProcessedCanvas);
    el.ocrThreshold.addEventListener('input', () => {
      el.ocrThresholdVal.textContent = el.ocrThreshold.value;
      updateProcessedCanvas();
    });
    el.btnRunOcr.addEventListener('click', runOcr);

    setupCropEvents();

    // Parsed preview controls
    el.btnToggleRawOcr.addEventListener('click', () => {
      el.rawOcrDebug.classList.toggle('hidden');
      el.btnToggleRawOcr.textContent = el.rawOcrDebug.classList.contains('hidden')
        ? 'Zobrazit syrový text'
        : 'Skrýt syrový text';
    });
    el.btnReparseRawOcr.addEventListener('click', () => {
      parseAndShowPreview(el.rawOcrTextarea.value, imageCapturedAt || new Date());
    });
    el.btnDiscardParsed.addEventListener('click', () => {
      parsedDraft = [];
      el.parsedPreview.classList.add('hidden');
    });
    el.btnApplyParsed.addEventListener('click', applyParsedDraft);

    el.parsedRows.addEventListener('change', (e) => {
      const rowEl = e.target.closest('.parsed-row');
      if (!rowEl) return;
      const idx = Number(rowEl.dataset.idx);
      const row = parsedDraft[idx];
      if (!row) return;

      if (e.target.classList.contains('p-check')) {
        row.selected = e.target.checked;
        rowEl.classList.toggle('unchecked', !row.selected);
        el.parsedCountBadge.textContent = String(parsedDraft.filter((r) => r.selected).length);
      } else if (e.target.classList.contains('p-name')) {
        row.name = e.target.value;
        const m = L2Parser.findBestMatch(row.name, bosses);
        row.matchId = m ? m.boss.id : null;
        row.matchName = m ? m.boss.name : null;
        renderParsedDraft();
      } else if (e.target.classList.contains('p-type')) {
        row.type = e.target.value;
        if (row.type === 'window' && !row.endAt) {
          row.startAt = row.startAt || Date.now() + 3600000;
          row.endAt = row.startAt + 7200000;
        }
        if (row.type === 'exact' && !row.startAt) {
          row.startAt = Date.now() + 3600000;
        }
        renderParsedDraft();
      } else if (e.target.classList.contains('p-start')) {
        row.startAt = fromDatetimeLocalValue(e.target.value);
      } else if (e.target.classList.contains('p-end')) {
        row.endAt = fromDatetimeLocalValue(e.target.value);
      }
    });

    el.parsedRows.addEventListener('click', (e) => {
      if (e.target.classList.contains('p-remove')) {
        const rowEl = e.target.closest('.parsed-row');
        if (!rowEl) return;
        parsedDraft.splice(Number(rowEl.dataset.idx), 1);
        renderParsedDraft();
      }
    });

    // Topbar & hero actions
    el.btnNotifyPerm.addEventListener('click', async () => {
      const perm = await L2Notify.requestPermission();
      updateNotifyButton();
      if (perm === 'granted') {
        L2Notify.sendBrowserNotification('L2 RB Tracker', 'Upozornění fungují! Pípnu ti před spawnem RB.');
        L2Notify.playSound(settings.soundStyle, settings.volume);
      } else if (perm === 'denied') {
        L2Notify.showToast(
          'Notifikace blokovány',
          'Povol je prosím u zámku vedle adresního řádku prohlížeče. Zvuky fungují dál.',
          'error'
        );
      }
    });

    el.btnOpenSettings.addEventListener('click', openSettingsModal);
    el.btnCloseSettings.addEventListener('click', closeSettingsModal);
    el.btnSaveSettings.addEventListener('click', saveSettingsFromModal);
    el.volumeSlider.addEventListener('input', () => {
      el.volumeVal.textContent = `${el.volumeSlider.value}%`;
    });
    const runTestAlert = () => {
      L2Notify.playSound(
        el.settingsModal.classList.contains('hidden') ? settings.soundStyle : el.soundStyleSelect.value,
        el.settingsModal.classList.contains('hidden') ? settings.volume : Number(el.volumeSlider.value)
      );
      L2Notify.showToast('🔔 Test upozornění', 'Takhle tě aplikace upozorní před spawnem RB.', 'alert');
      if (settings.browserNotif) {
        L2Notify.sendBrowserNotification('Test — L2 RB Tracker', 'Takhle vypadá upozornění na spawn RB!');
      }
    };
    el.btnHeroTest.addEventListener('click', runTestAlert);
    el.btnTestAlertSettings.addEventListener('click', runTestAlert);

    el.btnHeroAlive.addEventListener('click', () => {
      const boss = bosses.find((b) => b.id === currentHeroBossId);
      if (!boss) return;
      boss.type = 'alive';
      boss.startAt = null;
      boss.endAt = null;
      boss.updatedAt = Date.now();
      saveBosses();
      dbUpsertList([boss]);
      tick();
    });

    el.btnHeroMute.addEventListener('click', () => {
      const boss = bosses.find((b) => b.id === currentHeroBossId);
      if (!boss) return;
      boss.notify = boss.notify === false ? true : false;
      saveBosses();
      tick();
    });

    el.btnLoadDemo.addEventListener('click', loadDemoData);
    el.btnAddManualHero.addEventListener('click', () => openBossModal(null));
    el.btnAddManual.addEventListener('click', () => openBossModal(null));

    // Boss list search, filter, actions
    el.searchInput.addEventListener('input', () => {
      searchQuery = el.searchInput.value;
      tick();
    });
    el.catTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.cat-tab');
      if (!tab) return;
      activeCategory = tab.dataset.cat;
      tick();
    });
    el.btnToggleGroup.addEventListener('click', () => {
      groupByCategory = !groupByCategory;
      el.btnToggleGroup.textContent = groupByCategory ? '⏱ Podle času' : '🗂 Podle kategorií';
      el.btnToggleGroup.classList.toggle('btn-secondary', groupByCategory);
      el.btnToggleGroup.classList.toggle('btn-ghost', !groupByCategory);
      tick();
    });
    [el.scanCategory, el.serverOffsetSelect].forEach((sel) => {
      sel.addEventListener('change', () => {
        if (!el.parsedPreview.classList.contains('hidden') && el.rawOcrTextarea.value.trim()) {
          parseAndShowPreview(el.rawOcrTextarea.value, imageCapturedAt || new Date());
        }
      });
    });
    el.filterPills.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-pill');
      if (!btn) return;
      activeFilter = btn.dataset.filter;
      el.filterPills.querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', p === btn));
      tick();
    });
    el.bossList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      const item = e.target.closest('.boss-item');
      if (!btn || !item) return;
      const id = item.dataset.id;
      const boss = bosses.find((b) => b.id === id);
      if (!boss) return;
      const action = btn.dataset.action;

      if (action === 'toggle-notify') {
        boss.notify = boss.notify === false ? true : false;
        saveBosses();
        tick();
      } else if (action === 'edit') {
        openBossModal(boss);
      } else if (action === 'delete') {
        bosses = bosses.filter((b) => b.id !== id);
        saveBosses();
        dbDeleteOne(id);
        tick();
      }
    });

    // Boss modal
    el.bossTypeInput.addEventListener('change', syncBossModalFields);
    el.btnCloseBossModal.addEventListener('click', closeBossModal);
    el.btnCancelBossModal.addEventListener('click', closeBossModal);
    el.bossForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = el.editBossId.value;
      const name = el.bossNameInput.value.trim();
      const category = el.bossCategoryInput.value;
      const type = el.bossTypeInput.value;
      const note = el.bossNoteInput.value.trim();
      const notify = el.bossNotifyInput.checked;
      const startAt = type === 'alive' || type === 'dead' ? null : fromDatetimeLocalValue(el.bossStartInput.value);
      const endAt = type === 'window' ? fromDatetimeLocalValue(el.bossEndInput.value) : null;

      if (!name) return;
      if (type === 'window' && startAt && endAt && endAt <= startAt) {
        L2Notify.showToast('Neplatné okno', 'Konec respawn okna musí být až po začátku.', 'error');
        return;
      }

      let savedBoss = null;
      if (id) {
        const existing = bosses.find((b) => b.id === id);
        if (existing) {
          existing.name = name;
          existing.category = category;
          existing.type = type;
          existing.note = note;
          existing.notify = notify;
          existing.startAt = startAt;
          existing.endAt = endAt;
          existing.updatedAt = Date.now();
          for (const k of Object.keys(firedAlerts)) {
            if (k.startsWith(existing.id + '|')) delete firedAlerts[k];
          }
          saveFired();
          savedBoss = existing;
        }
      } else {
        savedBoss = {
          id: uid(),
          name,
          category,
          type,
          note,
          notify,
          startAt,
          endAt,
          updatedAt: Date.now(),
        };
        bosses.push(savedBoss);
      }

      saveBosses();
      if (savedBoss) dbUpsertList([savedBoss]);
      closeBossModal();
      tick();
    });

    // Modal backdrop & Esc close
    [el.bossModal, el.settingsModal, el.dbModal].forEach((m) => {
      m.addEventListener('click', (e) => {
        if (e.target === m) m.classList.add('hidden');
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeBossModal();
        closeSettingsModal();
        el.dbModal.classList.add('hidden');
      }
    });

    // Shared DB modal
    el.btnDbConfig.addEventListener('click', () => {
      const cfg = window.L2Db ? L2Db.getConfig() : { supabaseUrl: '', supabaseKey: '', roomId: 'default', isConfigured: false };
      el.dbUrlInput.value = cfg.supabaseUrl || '';
      el.dbKeyInput.value = cfg.supabaseKey || '';
      el.dbRoomInput.value = cfg.roomId || 'default';
      el.dbStatusMsg.textContent = cfg.isConfigured
        ? `Stav: Připojeno k místnosti „${cfg.roomId}“${cfg.isOverride ? ' (uloženo v prohlížeči)' : ' (z config.js)'}.`
        : 'Stav: Lokální režim — data jsou jen v tomto prohlížeči.';
      el.dbModal.classList.remove('hidden');
    });
    el.btnCloseDbModal.addEventListener('click', () => el.dbModal.classList.add('hidden'));
    el.dbForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = el.dbUrlInput.value.trim();
      const key = el.dbKeyInput.value.trim();
      const room = el.dbRoomInput.value.trim() || 'default';
      if (!url || !key) {
        L2Notify.showToast('Chybí údaje', 'Vyplň prosím Supabase Project URL i Anon Key.', 'error');
        return;
      }
      L2Db.saveOverrideConfig(url, key, room);
      updateDbButton();
      el.dbModal.classList.add('hidden');
      await syncFromDb(false);
    });
    el.btnSyncNow.addEventListener('click', async () => {
      await syncFromDb(false);
    });
    el.btnClearDbConfig.addEventListener('click', () => {
      L2Db.clearOverrideConfig();
      updateDbButton();
      el.dbModal.classList.add('hidden');
      L2Notify.showToast('Odpojeno', 'Přepnuto zpět do výchozího nastavení.', 'success');
    });

    // Export / Import / Clear
    el.btnExportJson.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ bosses, settings }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `l2-rb-zaloha-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    el.btnImportJson.addEventListener('click', () => el.importJsonInput.click());
    el.importJsonInput.addEventListener('change', () => {
      const file = el.importJsonInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (Array.isArray(data)) bosses = data;
          else if (Array.isArray(data.bosses)) {
            bosses = data.bosses;
            if (data.settings) {
              settings = { ...DEFAULT_SETTINGS, ...data.settings };
              saveSettings();
            }
          } else {
            throw new Error('Neplatný formát');
          }
          saveBosses();
          dbUpsertList(bosses);
          tick();
          L2Notify.showToast('Import hotov', `Načteno ${bosses.length} RB.`, 'success');
        } catch (_) {
          L2Notify.showToast('Chyba importu', 'Vybraný soubor není platná JSON záloha.', 'error');
        }
      };
      reader.readAsText(file);
      el.importJsonInput.value = '';
    });

    el.btnClearAll.addEventListener('click', () => {
      if (!bosses.length) return;
      if (confirm('Opravdu chceš smazat všechny Raid Bossy ze seznamu?')) {
        bosses = [];
        firedAlerts = {};
        saveBosses();
        saveFired();
        dbClearAll();
        tick();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncFromDb(true);
      tick();
    });
  }

  // Init
  updateDbButton();
  updateNotifyButton();
  bindEvents();
  tick();
  syncFromDb(true);
  setInterval(tick, 1000);
  setInterval(() => syncFromDb(true), 20000);
})();
