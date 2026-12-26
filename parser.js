(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.L2Parser = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const MONTHS = {
    jan: 0, led: 0, january: 0,
    feb: 1, uno: 1, february: 1,
    mar: 2, bre: 2, march: 2,
    apr: 3, dub: 3, april: 3,
    may: 4, kve: 4,
    jun: 5, cer: 5, june: 5,
    jul: 6, crv: 6, july: 6,
    aug: 7, srp: 7, august: 7,
    sep: 8, zar: 8, september: 8,
    oct: 9, rij: 9, october: 9,
    nov: 10, lis: 10, november: 10,
    dec: 11, pro: 11, december: 11,
  };

  const HEADER_NOISE = /^(lvl|lv|level|name|boss|boss\s*name|raid\s*boss|rb|status|stav|respawn|spawn|time|cas|čas|loc|location|info|remaining|odpocet|odpočet|timer|next|dalsi|další|server|server\s*time|radar|updated|aktualizovano|aktualizováno)(\s*[/|,\-:\s]\s*(lvl|lv|level|name|boss|boss\s*name|raid\s*boss|rb|status|stav|respawn|spawn|time|cas|čas|loc|location|info|remaining|odpocet|odpočet|timer|next|dalsi|další|radar))*$/i;

  const EPIC_NAMES = ['antharas', 'valakas', 'baium', 'queen ant', 'orfen', 'core', 'zaken', 'frintezza', 'beleth'];

  const ALIVE_RE = /\b(alive|zivy|živý|ziva|živá|spawned|live|online|available|aktivni|aktivní|up)\b/i;
  const DEAD_RE = /\b(dead|mrtvy|mrtvý|mrtva|mrtvá|killed|zabity|zabitý|respawning|waiting|ceka|čeká)\b/i;
  const COUNTDOWN_HINT_RE = /\b(in|za|left|remain(?:ing)?|countdown|odpocet|odpočet|cd|resp(?:awn)?\s*in|zbývá|zbyva)\b/i;

  function stripDiacritics(str) {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function normalizeNameKey(name) {
    if (!name) return '';
    return stripDiacritics(String(name))
      .toLowerCase()
      .replace(/\[\s*lv\.?\s*\d+\s*\]|\(\s*lv\.?\s*\d+\s*\)/gi, ' ')
      .replace(/\b(lv|lvl|level)\.?\s*\d+\b/gi, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/\s+/g, ' ');
  }

  const KNOWN_L2_BOSSES = [
    // Epic
    'Queen Ant', 'Core', 'Orfen', 'Zaken', 'Baium', 'Antharas', 'Valakas', 'Frintezza', 'Beleth',
    // Sub & Nobl
    "Shilen's Messenger Cabrio", 'Death Lord Hallate', 'Kernon', 'Longhorn Golkonda', 'Flame of Splendor Barakiel',
    // Alliance
    "Ketra's Hero Hekaton", "Ketra's Commander Tayr", "Ketra's Chief Brakki",
    "Varka's Hero Shadith", "Varka's Commander Mos", "Varka's Chief Horus",
    // 80+
    'Uruka', 'Sailren', 'Tiat', 'Ekimus', 'Baylor', 'Darnel', 'Kechi', 'Tears',
    'Ember', 'Nastron', 'Ashakiel', 'Anaz', 'Master Anays',
    // 70+
    'Korim', "Anakim's Nemesis Zakaron", 'Roaring Skylancer', "Fafurion's Herald Lokness",
    'Beast Lord Behemoth', 'Palibati Queen Themis', 'Meanas Anor', 'Immortal Savior Mardil',
    'Doom Blade Tanatos', 'Water Dragon Seer Sheshark', 'Vanor Chief Kandra', 'Plague Golem',
    'Icicle Emperor Bumbalump', 'Antharas Priest Cloe', 'Krokian Padisha Sobekk',
    'Death Lord Ipos', 'Death Lord Shax', 'Storm Winged Naga', 'Last Lesser Giant Olkuth',
    'Palatanos of Horrific Power', 'Ocean Flame Ashakiel', 'Bloody Empress Decarbia',
    'Hestia, Guardian Deity of the Hot Springs', 'Cherub Galaxia', 'Fire of Wrath Shuriel',
    'Last Lesser Giant Glaki', 'Demon Kurikups', 'Lord Ishka', 'Lilith', 'Anakim',
    // 60+
    'Ancient Weird Drake', 'Lord of Destruction', 'Gorgolos', 'Taik High Prefect Arak',
    'Giant Marpanak', 'Furious Thieles', 'Fairy Queen Timiniel', 'Rahha', 'Shilen\'s Priest Hisilrome',
    'Demon\'s Agent Falston', 'Guardian of the Statue of Giant Karum', 'The 3rd Underwater Guardian',
    'Hekaton Prime', 'Ghost of the Well Lidia', 'Roaring Lord Kastor', 'Enmity Ghost Ramdal',
    // 50+
    'Zaken\'s Butcher Krantz', 'Ghost Knight Kabed', 'Carnamakos', 'Beleth\'s Seer Sephia',
    'Captain of the Ice Queen\'s Royal Guard', 'Bandit Leader Barda', 'Red Flag Shaka',
    'Eva\'s Guardian Millenu', 'Atraiban', 'Deadman Ereve', 'Cursed Clara', 'Fairy Queen',
    'Magus Kenishee', 'Harit Guardian Garangky', 'Necrosentinel Guard', 'Pan Dryad',
    'Sorcerer Isirr', 'Biconne of Blue Sky', 'Verfa', 'Katu Van Leader Atui', 'Grave Robber Kim',
    // 20-40+
    'Discarded Guardian', 'Zombie Lord Crowl', 'Zombie Lord Farakelsus', 'Langk Matriarch Rashkos',
    'Paniel the Unicorn', 'Sukar Wererat Chief', 'Tracker Leader Sharuk', 'Serpent Demon Bifrons',
    'Malex Herald of Dagoniel', 'Ikuntai', 'Mammon Collector Talos', 'Madness Beast',
    'Remnant of Chaos', 'Tiger Hornet', 'Elf Renoa', 'Ragraman',
    'Turek Mercenary Captain', 'Nurka\'s Messenger', 'Vuku Grand Seer Gharmash', 'Kuroboros\' Priest',
    'Unrequited Kael', 'Cat\'s Eye Bandit', 'Eye of Beleth', 'Earth Protector Panathen',
    'Soul Scavenger', 'Flame Lord Shadar', 'Corsair Captain Kylon', 'Captain of Red Flag Shaka',
    'Skyla', 'Stakato Queen Zyrnna', 'Flamelord', 'Black Lily', 'Water Spirit Lian',
    'Gwindorr', 'Apepi', 'Iron Giant Totem', 'Timak Orc Gosmos', 'Timak Orc Hunter A',
    'Shacram', 'Fafurion\'s Page Sika', 'Rotten Tree Repiro', 'Dread Avenger Kraven',
    'Handmaiden of Orfen', 'Premo Prime', 'Queen\'s Royal Guard', 'Cursed Guardian',
    'Enchanted Forest Watcher Ruell', 'King Tarlk', 'Gargoyle Lord Sirocco',
  ];

  function ocrLooseKey(name) {
    return normalizeNameKey(name)
      .replace(/0/g, 'o')
      .replace(/[1|l]/g, 'i')
      .replace(/5/g, 's')
      .replace(/3/g, 'e')
      .replace(/8/g, 'b')
      .replace(/4/g, 'a')
      .replace(/rn/g, 'm')
      .replace(/vv/g, 'w')
      .replace(/cl/g, 'd')
      .replace(/ /g, '');
  }

  function correctBossNameFromDictionary(name) {
    if (!name) return name;
    const key = normalizeNameKey(name);
    const loose = ocrLooseKey(name);
    if (!key || loose.length < 4) return name;

    let bestName = null;
    let bestScore = 0;

    for (const candidate of KNOWN_L2_BOSSES) {
      const cKey = normalizeNameKey(candidate);
      const cLoose = ocrLooseKey(candidate);
      if (key === cKey) return candidate;
      if (loose === cLoose) return candidate;

      const maxLen = Math.max(loose.length, cLoose.length);
      if (Math.abs(loose.length - cLoose.length) > Math.ceil(maxLen * 0.3)) continue;
      const dist = levenshtein(loose, cLoose);
      const score = 1 - dist / maxLen;
      if (score >= 0.78 && score > bestScore) {
        bestScore = score;
        bestName = candidate;
      }
    }

    return bestName || name;
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const al = a.length;
    const bl = b.length;
    if (al === 0) return bl;
    if (bl === 0) return al;
    let prev = new Array(bl + 1);
    let curr = new Array(bl + 1);
    for (let j = 0; j <= bl; j++) prev[j] = j;
    for (let i = 1; i <= al; i++) {
      curr[0] = i;
      for (let j = 1; j <= bl; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      const tmp = prev;
      prev = curr;
      curr = tmp;
    }
    return prev[bl];
  }

  function findBestMatch(name, existingBosses) {
    if (!existingBosses || !existingBosses.length) return null;
    const key = normalizeNameKey(name);
    const loose = ocrLooseKey(name);
    if (!key) return null;

    let best = null;
    let bestScore = 0;

    for (const boss of existingBosses) {
      const bKey = normalizeNameKey(boss.name);
      const bLoose = ocrLooseKey(boss.name);
      if (!bKey) continue;

      if (key === bKey) {
        return { boss, score: 1 };
      }
      if (loose && loose === bLoose) {
        if (0.96 > bestScore) {
          bestScore = 0.96;
          best = boss;
        }
        continue;
      }

      const maxLen = Math.max(loose.length, bLoose.length);
      if (maxLen < 3) continue;
      const dist = levenshtein(loose, bLoose);
      const score = 1 - dist / maxLen;

      if (score >= 0.78 && score > bestScore) {
        bestScore = score;
        best = boss;
      }
    }

    return best ? { boss: best, score: bestScore } : null;
  }

  function normalizeTimeTypos(line) {
    let s = line
      .replace(/[–—−~]/g, '-')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/;/g, ':')
      .replace(/(\d)\s*,\s*(\d{2})\s*,\s*(20\d{2})/g, '$1.$2.$3')
      // Compact date from OCR: "26122026" -> "26.12.2026"
      .replace(/\b([0-3]\d)([01]\d)(20\d{2})\b/g, '$1.$2.$3')
      // Spaced date from OCR: "26 12 2026" or "26. 12. 2026" -> "26.12.2026"
      .replace(/\b([0-3]?\d)[.\s]+([01]?\d)[.\s]+(20\d{2})\b/g, '$1.$2.$3')
      // Fix O/o/I/l inside time-like tokens containing ':': "18:3O", "O9:15", "l2:30"
      .replace(/\b([0-2OoIl])([0-9OoIl])\s*:\s*([0-5OoIl])([0-9OoIl])(?:\s*:\s*([0-5OoIl])([0-9OoIl]))?\b/g, (m, h1, h2, m1, m2, s1, s2) => {
        const clean = (x) => x.replace(/[Oo]/g, '0').replace(/[Il]/g, '1');
        const h = clean(h1 + h2);
        const mm = clean(m1 + m2);
        const ss = s1 && s2 ? ':' + clean(s1 + s2) : '';
        if (+h >= 0 && +h <= 23 && +mm >= 0 && +mm <= 59) return `${h}:${mm}${ss}`;
        return m;
      })
      // Missing colon in window pair: "0230 - 0300" or "2330-0000" -> "02:30 - 03:00"
      .replace(/\b([0-2]\d)([0-5]\d)\s*-\s*([0-2]\d)([0-5]\d)\b/g, '$1:$2 - $3:$4')
      // Normalize spaces around ':'
      .replace(/\s*:\s*/g, ':')
      // Normalize spaces around '-' between two times
      .replace(/(\d{1,2}:\d{2}(?::\d{2})?)\s*[-_=]\s*(\d{1,2}:\d{2}(?::\d{2})?)/g, '$1 - $2');

    return s;
  }

  function buildDate(year, month, day, hour, minute, second) {
    const d = new Date(year, month, day, hour, minute, second || 0, 0);
    if (
      d.getFullYear() !== year ||
      d.getMonth() !== month ||
      d.getDate() !== day
    ) {
      return null;
    }
    return d;
  }

  function inferSameDayDate(hour, minute, second, refDate) {
    const candidate = new Date(
      refDate.getFullYear(),
      refDate.getMonth(),
      refDate.getDate(),
      hour,
      minute,
      second || 0,
      0
    );
    // If more than 45 min in the past, assume tomorrow
    if (candidate.getTime() < refDate.getTime() - 45 * 60 * 1000) {
      candidate.setDate(candidate.getDate() + 1);
    }
    return candidate;
  }

  function parseDatePart(dateStr, refDate) {
    const s = dateStr.trim();
    // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (m) {
      return { year: +m[1], month: +m[2] - 1, day: +m[3] };
    }
    // DD.MM.YYYY or DD/MM/YYYY or DD.MM. or DD/MM
    m = s.match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4})?)?\.?$/);
    if (m) {
      const day = +m[1];
      const month = +m[2] - 1;
      let year = refDate.getFullYear();
      if (m[3]) {
        year = m[3].length === 2 ? 2000 + +m[3] : +m[3];
      } else if (month < refDate.getMonth() - 6) {
        year += 1;
      } else if (month > refDate.getMonth() + 6) {
        year -= 1;
      }
      if (day >= 1 && day <= 31 && month >= 0 && month <= 11) {
        return { year, month, day };
      }
    }
    // "Dec 26" or "26 Dec"
    m = s.match(/^([a-zA-Z]{3,9})\s+(\d{1,2})$/);
    if (m) {
      const mon = MONTHS[stripDiacritics(m[1]).toLowerCase()];
      if (mon !== undefined) {
        return { year: refDate.getFullYear(), month: mon, day: +m[2] };
      }
    }
    m = s.match(/^(\d{1,2})\s+([a-zA-Z]{3,9})$/);
    if (m) {
      const mon = MONTHS[stripDiacritics(m[2]).toLowerCase()];
      if (mon !== undefined) {
        return { year: refDate.getFullYear(), month: mon, day: +m[1] };
      }
    }
    return null;
  }

  function parseHourMinSec(timeStr) {
    const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(am|pm))?$/i);
    if (!m) return null;
    let h = +m[1];
    const min = +m[2];
    const sec = m[3] ? +m[3] : 0;
    const ampm = m[4] ? m[4].toLowerCase() : null;
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
    if (h < 0 || h > 23 || min < 0 || min > 59 || sec < 0 || sec > 59) return null;
    return { h, min, sec };
  }

  function parseCountdownDurationMs(text) {
    // 1d 02:15:30
    let m = text.match(/\b(\d{1,2})\s*d(?:ays?|ny|ni|ní)?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\b/i);
    if (m) {
      const ms = ((+m[1] * 86400) + (+m[2] * 3600) + (+m[3] * 60) + (+m[4] || 0)) * 1000;
      return { ms, match: m[0] };
    }

    // 1d 2h 30m 15s / 2h 15m / 45m / 30 min / 2 hod 15 min
    const relRe = /(?:\b(\d{1,3})\s*(?:d|day|days|den|dny|dni|dní)\b\s*)?(?:\b(\d{1,3})\s*(?:h|hr|hrs|hod|hour|hours)\b\s*)?(?:\b(\d{1,3})\s*(?:m|min|mins|minute|minutes)\b\s*)?(?:\b(\d{1,3})\s*(?:s|sec|secs|sek|second|seconds)\b)?/gi;
    let best = null;
    while ((m = relRe.exec(text)) !== null) {
      if (m.index === relRe.lastIndex) {
        relRe.lastIndex++;
        continue;
      }
      const raw = m[0].trim();
      if (!raw) continue;
      if (!m[1] && !m[2] && !m[3] && !m[4]) continue;
      const ms =
        ((+m[1] || 0) * 86400 +
          (+m[2] || 0) * 3600 +
          (+m[3] || 0) * 60 +
          (+m[4] || 0)) * 1000;
      if (ms > 0 && (!best || raw.length > best.match.length)) {
        best = { ms, match: raw };
      }
    }
    if (best) return best;

    // HH:MM:SS where HH >= 24 OR countdown hint present
    m = text.match(/\b(\d{1,3}):(\d{2}):(\d{2})\b/);
    if (m) {
      const h = +m[1];
      const min = +m[2];
      const sec = +m[3];
      if (min < 60 && sec < 60 && (h >= 24 || COUNTDOWN_HINT_RE.test(text))) {
        return { ms: (h * 3600 + min * 60 + sec) * 1000, match: m[0] };
      }
    }
    return null;
  }

  function cleanBossName(raw, matchedSpans) {
    let s = raw;

    // In L2 tables, order is always: [Lvl] [Boss name] [Status] [Respawn] [Radar]
    // Cut off everything from the first Dead/Alive status word or full date onwards.
    const statusCut = s.search(/\b(dead|alive|killed|spawned|zivy|živý|mrtvy|mrtvý|respawning)\b/i);
    if (statusCut > 2) {
      s = s.slice(0, statusCut);
    }
    const dateCut = s.search(/\b(\d{1,2}[./]\d{1,2}[./]20\d{2}|20\d{2}[-/.]\d{1,2}[-/.]\d{1,2})\b/);
    if (dateCut > 2) {
      s = s.slice(0, dateCut);
    }

    for (const span of matchedSpans) {
      if (span) s = s.replace(span, ' ');
    }

    // Remove status, Radar button (and common OCR misreads) & hint keywords
    s = s
      .replace(ALIVE_RE, ' ')
      .replace(DEAD_RE, ' ')
      .replace(/\b(radar|rader|radan|radav|radin|dadar|fadar|fada|fade|padar|desh|rad[ae]r)\b/gi, ' ')
      .replace(/\b\d{1,2}[.\s]\d{1,2}[.\s]20\d{2}\b/g, ' ')
      .replace(/\b\d{2}[01]\d20\d{2}\b/g, ' ')
      .replace(/\b\d{4,5}\b/g, ' ')
      .replace(/\b\d{1,2}\s*-\s*\d{1,2}\b/g, ' ')
      .replace(/\b(respawn|spawn|time|timer|status|remaining|left|countdown|odpocet|odpočet|in|za|to|do|next|dalsi|další|at|na|v|ve|approx|around|window|okno|killed|zabit[ýáé]?|utc|cet|cest|gmt[+\-]?\d*)\b/gi, ' ')
      .replace(/\[\s*lv\.?\s*\d+\s*\]|\(\s*lv\.?\s*\d+\s*\)/gi, ' ')
      .replace(/\b(lv|lvl|level)\.?\s*\d{1,3}\b/gi, ' ')
      // Leading list numbering like "1. " or "12) "
      .replace(/^\s*\d{1,3}[.)\]]\s+/, ' ')
      // Separators & stray punctuation
      .replace(/[|•·→⇒»«—–~:;,()[\]{}]+/g, ' ')
      .replace(/^\s*[-_./\\]+\s*|\s*[-_./\\]+\s*$/g, ' ')
      .replace(/\s+-\s+/g, ' ')
      // Trailing stray digits (like standalone level column "80" or "75")
      .replace(/\s+\d{1,3}\s*$/g, ' ')
      .replace(/^\s*\d{1,3}\s+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!s || s.length < 3) return '';
    if (/^[\d\s\-:./]+$/.test(s)) return '';
    if (HEADER_NOISE.test(stripDiacritics(s))) return '';
    // Reject obvious tab/UI labels
    if (/(sub\s*&\s*nobl|lvl\+|alliance\s+epic|server\s*time)/i.test(s)) return '';
    return s;
  }

  function parseLine(rawLine, refDate) {
    const trimmed = String(rawLine || '').trim();
    if (!trimmed || trimmed.length < 3) return null;

    const line = normalizeTimeTypos(trimmed);
    const plain = stripDiacritics(line);
    if (HEADER_NOISE.test(plain)) return null;

    const matchedSpans = [];
    let type = null;
    let startAt = null;
    let endAt = null;
    let note = '';
    let level = null;

    // Ignore Server Time footer line
    if (/server\s*time\s*:/i.test(plain)) return null;

    // Capture level note if present ("Lv. 70" or leading column "70 Korim ...")
    const lvlMatch = line.match(/\b(?:lv|lvl|level)\.?\s*(\d{1,3})\b/i);
    if (lvlMatch) {
      level = Number(lvlMatch[1]);
      note = `Lv. ${level}`;
    } else {
      const leadLvl = line.match(/^\s*(\d{2})\s+[A-Za-z]/);
      if (leadLvl) {
        const n = Number(leadLvl[1]);
        if (n >= 20 && n <= 99) {
          level = n;
          note = `Lv. ${n}`;
        }
      }
    }

    // 1. Date+time WINDOW: "26.12.2026 18:00 - 22:00" OR missing hyphen "26.12.2026 18:00 22:00"
    const dtWinRe = /(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?\.?)\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:am|pm))?)\s*(?:-|to|do|\s)\s*(?:(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?\.?)\s+)?(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:am|pm))?)/i;
    let m = line.match(dtWinRe);
    if (m) {
      const d1 = parseDatePart(m[1], refDate);
      const t1 = parseHourMinSec(m[2]);
      const d2 = m[3] ? parseDatePart(m[3], refDate) : d1;
      const t2 = parseHourMinSec(m[4]);
      if (d1 && t1 && d2 && t2) {
        const sDate = buildDate(d1.year, d1.month, d1.day, t1.h, t1.min, t1.sec);
        let eDate = buildDate(d2.year, d2.month, d2.day, t2.h, t2.min, t2.sec);
        if (sDate && eDate) {
          if (!m[3] && eDate.getTime() <= sDate.getTime()) {
            eDate.setDate(eDate.getDate() + 1);
          }
          type = 'window';
          startAt = sDate.getTime();
          endAt = eDate.getTime();
          matchedSpans.push(m[0]);
        }
      }
    }

    // 2. Time-only WINDOW: "18:00 - 22:00" or missing hyphen "18:00 22:00"
    if (!type) {
      const tWinRe = /\b(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:am|pm))?)\s*(?:-|to|do|\s+)\s*(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:am|pm))?)\b/i;
      m = line.match(tWinRe);
      if (m) {
        const t1 = parseHourMinSec(m[1]);
        const t2 = parseHourMinSec(m[2]);
        if (t1 && t2) {
          const sDate = inferSameDayDate(t1.h, t1.min, t1.sec, refDate);
          const eDate = new Date(sDate.getTime());
          eDate.setHours(t2.h, t2.min, t2.sec, 0);
          if (eDate.getTime() <= sDate.getTime()) {
            eDate.setDate(eDate.getDate() + 1);
          }
          // If the window already opened earlier today and hasn't ended yet, pull back by 1 day
          const prevStart = new Date(sDate.getTime() - 86400000);
          const prevEnd = new Date(eDate.getTime() - 86400000);
          if (prevStart.getTime() <= refDate.getTime() && prevEnd.getTime() > refDate.getTime()) {
            startAt = prevStart.getTime();
            endAt = prevEnd.getTime();
          } else {
            startAt = sDate.getTime();
            endAt = eDate.getTime();
          }
          type = 'window';
          matchedSpans.push(m[0]);
        }
      }
    }

    // 3. Date + exact time: "26.12.2026 18:30", "26.12 18:30:00", "2026-12-26 18:30", "Dec 26 18:30"
    if (!type) {
      const dtRe = /(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?\.?|[a-zA-Z]{3,9}\s+\d{1,2}|\d{1,2}\s+[a-zA-Z]{3,9})[, ]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:am|pm))?)/i;
      m = line.match(dtRe);
      if (m) {
        const dp = parseDatePart(m[1], refDate);
        const tp = parseHourMinSec(m[2]);
        if (dp && tp) {
          const dt = buildDate(dp.year, dp.month, dp.day, tp.h, tp.min, tp.sec);
          if (dt) {
            type = 'exact';
            startAt = dt.getTime();
            matchedSpans.push(m[0]);
          }
        }
      }
    }

    // 4. Relative countdown: "2h 15m", "1d 03:20:00", "45 min", "in 01:20:00"
    if (!type) {
      const rel = parseCountdownDurationMs(line);
      if (rel) {
        type = 'countdown';
        startAt = refDate.getTime() + rel.ms;
        matchedSpans.push(rel.match);
      }
    }

    // 5. Bare clock time: "18:30" or "21:15:30"
    if (!type) {
      const tRe = /\b(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:am|pm))?)\b/i;
      m = line.match(tRe);
      if (m) {
        const tp = parseHourMinSec(m[1]);
        if (tp) {
          const dt = inferSameDayDate(tp.h, tp.min, tp.sec, refDate);
          type = 'exact';
          startAt = dt.getTime();
          matchedSpans.push(m[0]);
        }
      }
    }

    // 6. Status-only lines: "Queen Ant Alive", "Baium Dead"
    if (!type) {
      if (ALIVE_RE.test(plain)) {
        type = 'alive';
      } else if (DEAD_RE.test(plain)) {
        type = 'dead';
      }
    }

    if (!type) return null;

    const rawName = cleanBossName(line, matchedSpans);
    if (!rawName) return null;

    // Ignore pure noise words
    if (/^(alive|dead|online|offline|respawn|spawn|time|status|error|loading)$/i.test(rawName)) {
      return null;
    }

    const name = correctBossNameFromDictionary(rawName);
    return {
      name,
      type, // exact | window | countdown | alive | dead
      startAt,
      endAt,
      note,
      level,
      rawLine: trimmed,
    };
  }

  function inferCategory(name, level) {
    const key = normalizeNameKey(name);
    if (EPIC_NAMES.some((e) => key === e || key === `epic ${e}`)) return 'Epic';
    if (Number.isFinite(level)) {
      if (level <= 49) return '20-40 lvl+';
      if (level <= 59) return '50 lvl+';
      if (level <= 69) return '60 lvl+';
      if (level <= 79) return '70 lvl+';
      return '80 lvl+';
    }
    return '';
  }

  function extractServerTime(text, refDateInput) {
    const refDate = refDateInput instanceof Date ? refDateInput : new Date(refDateInput || Date.now());
    const norm = normalizeTimeTypos(String(text || ''));
    // Match "Server Time: 19:19 26.12.2026" or "Server Time: 26.12.2026 19:19" or "Server Time: 19:19"
    const m = norm.match(
      /server\s*time\s*[:\-]?\s*(?:(\d{1,2}:\d{2}(?::\d{2})?)\s*(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?\.?)?|(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?\.?)\s+(\d{1,2}:\d{2}(?::\d{2})?))/i
    );
    if (!m) return null;

    const timeStr = m[1] || m[4];
    const dateStr = m[2] || m[3] || null;
    const tp = parseHourMinSec(timeStr);
    if (!tp) return null;

    let serverDate;
    if (dateStr) {
      const dp = parseDatePart(dateStr, refDate);
      if (dp) serverDate = buildDate(dp.year, dp.month, dp.day, tp.h, tp.min, tp.sec);
    }
    if (!serverDate) {
      serverDate = new Date(
        refDate.getFullYear(),
        refDate.getMonth(),
        refDate.getDate(),
        tp.h,
        tp.min,
        tp.sec,
        0
      );
    }
    if (!serverDate) return null;

    // Difference to add to Server Time to get Local Time
    const rawDiffMin = (refDate.getTime() - serverDate.getTime()) / 60000;
    const offsetMinutes = Math.round(rawDiffMin / 15) * 15;
    return { serverDate, offsetMinutes };
  }

  function parseText(text, refDateInput, existingBosses, options) {
    const refDate = refDateInput instanceof Date ? refDateInput : new Date(refDateInput || Date.now());
    const opts = options || {};
    const offsetMs = (Number(opts.serverOffsetMinutes) || 0) * 60 * 1000;
    const forcedCategory = opts.category && opts.category !== 'auto' ? opts.category : '';

    const lines = String(text || '').split(/\r?\n/);
    const results = [];

    for (const rawLine of lines) {
      const parsed = parseLine(rawLine, refDate);
      if (!parsed) continue;
      // Apply server-to-local time offset for non-countdown timestamps
      if (offsetMs && parsed.type !== 'countdown') {
        if (parsed.startAt) parsed.startAt += offsetMs;
        if (parsed.endAt) parsed.endAt += offsetMs;
      }
      const match = findBestMatch(parsed.name, existingBosses || []);
      const category = forcedCategory || inferCategory(parsed.name, parsed.level) || (match?.boss?.category || '');
      results.push({
        ...parsed,
        category,
        selected: true,
        matchId: match ? match.boss.id : null,
        matchName: match ? match.boss.name : null,
        matchScore: match ? match.score : 0,
      });
    }

    // Deduplicate identical names within the same scan (keep last occurrence)
    const dedup = new Map();
    for (const item of results) {
      const key = item.matchId || normalizeNameKey(item.name);
      dedup.set(key, item);
    }

    return Array.from(dedup.values());
  }

  return {
    parseText,
    parseLine,
    extractServerTime,
    inferCategory,
    normalizeNameKey,
    findBestMatch,
    levenshtein,
    stripDiacritics,
  };
});
