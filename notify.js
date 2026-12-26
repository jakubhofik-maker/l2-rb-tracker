(function (global) {
  'use strict';

  let audioCtx = null;

  function ensureAudioCtx() {
    if (!audioCtx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(ctx, freq, startOffset, duration, gainPeak, type) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), ctx.currentTime + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startOffset);
    osc.stop(ctx.currentTime + startOffset + duration + 0.03);
  }

  function playSound(style, volumePct) {
    if (!style || style === 'none') return;
    const vol = Math.max(0, Math.min(1, (volumePct ?? 70) / 100));
    if (vol <= 0.005) return;

    const ctx = ensureAudioCtx();
    if (!ctx) return;

    if (style === 'chime') {
      // Fantasy crystalline triad ascending (D5 - F#5 - A5 - D6)
      playTone(ctx, 587.33, 0.0, 0.7, vol * 0.22, 'triangle');
      playTone(ctx, 739.99, 0.12, 0.75, vol * 0.2, 'triangle');
      playTone(ctx, 880.0, 0.24, 0.85, vol * 0.22, 'sine');
      playTone(ctx, 1174.66, 0.38, 1.1, vol * 0.18, 'sine');
    } else if (style === 'bell') {
      // Warm bell strike with overtone
      playTone(ctx, 523.25, 0.0, 1.4, vol * 0.25, 'sine');
      playTone(ctx, 1046.5, 0.0, 0.9, vol * 0.1, 'triangle');
      playTone(ctx, 1567.98, 0.0, 0.5, vol * 0.06, 'sine');
    } else if (style === 'alarm') {
      // Double urgent pulse
      for (let i = 0; i < 3; i++) {
        playTone(ctx, 880, i * 0.28, 0.14, vol * 0.18, 'square');
        playTone(ctx, 660, i * 0.28 + 0.12, 0.14, vol * 0.14, 'square');
      }
    }
  }

  function getPermission() {
    if (!('Notification' in global)) return 'unsupported';
    return global.Notification.permission;
  }

  async function requestPermission() {
    if (!('Notification' in global)) return 'unsupported';
    try {
      return await global.Notification.requestPermission();
    } catch (_) {
      return global.Notification.permission;
    }
  }

  function sendBrowserNotification(title, body) {
    if (!('Notification' in global) || global.Notification.permission !== 'granted') {
      return false;
    }
    try {
      const n = new global.Notification(title, {
        body,
        tag: `l2rb-${title}`,
        renotify: true,
      });
      n.onclick = () => {
        global.focus();
        n.close();
      };
      return true;
    } catch (_) {
      return false;
    }
  }

  function showToast(title, body, variant) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${variant ? 'toast-' + variant : ''}`;
    el.innerHTML = `<div class="toast-title"></div><div class="toast-body"></div>`;
    el.querySelector('.toast-title').textContent = title;
    el.querySelector('.toast-body').textContent = body || '';
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 5200);
  }

  global.L2Notify = {
    playSound,
    getPermission,
    requestPermission,
    sendBrowserNotification,
    showToast,
  };
})(window);
