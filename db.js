(function (global) {
  'use strict';

  const STORAGE_DB_CFG = 'l2rb_db_config_v1';

  function getConfig() {
    const fileCfg = global.L2_DB_CONFIG || {};
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_DB_CFG) || '{}');
    } catch (_) {}

    const supabaseUrl = String(saved.supabaseUrl || fileCfg.supabaseUrl || '')
      .trim()
      .replace(/\/+$/, '');
    const supabaseKey = String(saved.supabaseKey || fileCfg.supabaseKey || '').trim();
    const roomId = String(saved.roomId || fileCfg.roomId || 'default').trim() || 'default';

    return {
      supabaseUrl,
      supabaseKey,
      roomId,
      isOverride: Boolean(saved.supabaseUrl && saved.supabaseKey),
      isConfigured: Boolean(supabaseUrl && supabaseKey),
    };
  }

  function saveOverrideConfig(supabaseUrl, supabaseKey, roomId) {
    const url = String(supabaseUrl || '').trim().replace(/\/+$/, '');
    const key = String(supabaseKey || '').trim();
    const room = String(roomId || 'default').trim() || 'default';
    if (!url || !key) {
      localStorage.removeItem(STORAGE_DB_CFG);
      return getConfig();
    }
    localStorage.setItem(
      STORAGE_DB_CFG,
      JSON.stringify({ supabaseUrl: url, supabaseKey: key, roomId: room })
    );
    return getConfig();
  }

  function clearOverrideConfig() {
    localStorage.removeItem(STORAGE_DB_CFG);
    return getConfig();
  }

  function headers(cfg, extra) {
    return {
      apikey: cfg.supabaseKey,
      Authorization: `Bearer ${cfg.supabaseKey}`,
      'Content-Type': 'application/json',
      ...(extra || {}),
    };
  }

  function toDbRow(boss, roomId) {
    return {
      id: boss.id,
      room_id: roomId,
      name: boss.name,
      category: boss.category || '',
      type: boss.type || 'exact',
      start_at: boss.startAt ? Number(boss.startAt) : null,
      end_at: boss.endAt ? Number(boss.endAt) : null,
      note: boss.note || '',
      notify: boss.notify !== false,
      updated_at: Number(boss.updatedAt || Date.now()),
    };
  }

  function fromDbRow(row) {
    return {
      id: row.id,
      name: row.name,
      category: row.category || '',
      type: row.type || 'exact',
      startAt: row.start_at !== null && row.start_at !== undefined ? Number(row.start_at) : null,
      endAt: row.end_at !== null && row.end_at !== undefined ? Number(row.end_at) : null,
      note: row.note || '',
      notify: row.notify !== false,
      updatedAt: Number(row.updated_at || Date.now()),
    };
  }

  async function request(path, options) {
    const cfg = getConfig();
    if (!cfg.isConfigured) {
      throw new Error('Databáze není nastavená.');
    }
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, {
      ...options,
      headers: headers(cfg, options?.headers),
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body?.message) msg = body.message;
      } catch (_) {}
      throw new Error(msg);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  async function fetchBosses() {
    const cfg = getConfig();
    const q = `raid_bosses?room_id=eq.${encodeURIComponent(cfg.roomId)}&select=*`;
    const rows = await request(q, { method: 'GET' });
    return Array.isArray(rows) ? rows.map(fromDbRow) : [];
  }

  async function upsertBosses(list) {
    if (!list || !list.length) return;
    const cfg = getConfig();
    const rows = list.map((b) => toDbRow(b, cfg.roomId));
    await request('raid_bosses?on_conflict=id', {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(rows),
    });
  }

  async function deleteBoss(id) {
    const cfg = getConfig();
    await request(
      `raid_bosses?id=eq.${encodeURIComponent(id)}&room_id=eq.${encodeURIComponent(cfg.roomId)}`,
      {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' },
      }
    );
  }

  async function clearRoom() {
    const cfg = getConfig();
    await request(`raid_bosses?room_id=eq.${encodeURIComponent(cfg.roomId)}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' },
    });
  }

  global.L2Db = {
    getConfig,
    saveOverrideConfig,
    clearOverrideConfig,
    fetchBosses,
    upsertBosses,
    deleteBoss,
    clearRoom,
  };
})(window);
