(function (global) {
  'use strict';

  let currentWorker = null;
  let currentWorkerLang = null;

  /**
   * Draws preprocessed image (optionally cropped) onto targetCanvas.
   * preset: 'dark_ui' | 'light_ui' | 'color_auto'
   */
  function preprocessToCanvas(sourceImg, targetCanvas, options) {
    const preset = options?.preset || 'dark_ui';
    const threshold = Number.isFinite(options?.threshold) ? options.threshold : 135;
    const crop = options?.crop || null; // { x, y, w, h } in natural image pixels

    const sx = crop ? Math.max(0, Math.round(crop.x)) : 0;
    const sy = crop ? Math.max(0, Math.round(crop.y)) : 0;
    const sw = crop
      ? Math.max(10, Math.min(sourceImg.naturalWidth - sx, Math.round(crop.w)))
      : sourceImg.naturalWidth;
    const sh = crop
      ? Math.max(10, Math.min(sourceImg.naturalHeight - sy, Math.round(crop.h)))
      : sourceImg.naturalHeight;

    // Upscale small game screenshots for dramatically better OCR accuracy
    let scale = 2.5;
    if (sw > 1400 || sh > 1000) scale = 1.5;
    if (sw > 2200 || sh > 1400) scale = 1.1;
    if (sw < 600 && sh < 400) scale = 3.0;

    // Keep max canvas dimension reasonable
    const maxDim = 2800;
    if (sw * scale > maxDim) scale = maxDim / sw;
    if (sh * scale > maxDim) scale = Math.min(scale, maxDim / sh);

    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));

    targetCanvas.width = tw;
    targetCanvas.height = th;
    const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceImg, sx, sy, sw, sh, 0, 0, tw, th);

    if (preset === 'color_auto') {
      return targetCanvas;
    }

    const imgData = ctx.getImageData(0, 0, tw, th);
    const d = imgData.data;

    // Quick average luminance check for dark_ui auto safeguard
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      // Weighted luminance that keeps bright gold/green/red game text visible
      let lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxCh = Math.max(r, g, b);
      if (preset === 'dark_ui') {
        // Favor max channel slightly so red/blue raid boss names on dark backgrounds don't vanish
        lum = 0.55 * lum + 0.45 * maxCh;
        const val = lum >= threshold ? 0 : 255; // invert: dark text on white background
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
      } else if (preset === 'light_ui') {
        // Boost contrast and threshold dark text on light background
        const val = lum <= threshold ? 0 : 255;
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return targetCanvas;
  }

  async function recognizeCanvas(canvas, lang, onProgress) {
    if (typeof global.Tesseract === 'undefined') {
      throw new Error(
        'Knihovna Tesseract.js se nenačetla. Zkontroluj připojení k internetu (nebo vlož text ručně).'
      );
    }

    const targetLang = lang || 'eng';

    const report = (status, pct) => {
      if (typeof onProgress === 'function') {
        onProgress({ status, progress: Math.max(0, Math.min(1, pct)) });
      }
    };

    const STATUS_MAP = {
      'loading tesseract core': 'Načítám OCR jádro…',
      'initializing tesseract': 'Inicializuji OCR…',
      'loading language traineddata': 'Stahuji jazykový model…',
      'initializing api': 'Připravuji čtení textu…',
      'recognizing text': 'Čtu text ze screenshotu…',
    };

    if (!currentWorker || currentWorkerLang !== targetLang) {
      if (currentWorker) {
        try {
          await currentWorker.terminate();
        } catch (_) {}
        currentWorker = null;
      }

      report('Spouštím OCR engine…', 0.05);
      currentWorker = await global.Tesseract.createWorker(targetLang, 1, {
        logger: (m) => {
          const label = STATUS_MAP[m.status] || m.status || 'Zpracovávám…';
          let pct = m.progress || 0;
          if (m.status === 'loading language traineddata') pct = 0.1 + pct * 0.35;
          else if (m.status === 'recognizing text') pct = 0.45 + pct * 0.54;
          else pct = Math.min(0.45, pct * 0.3);
          report(label, pct);
        },
      });
      currentWorkerLang = targetLang;

      await currentWorker.setParameters({
        preserve_interword_spaces: '1',
        tessedit_pageseg_mode: '6', // Assume uniform block of text (great for tables/lists)
      });
    } else {
      report('Čtu text ze screenshotu…', 0.25);
    }

    const result = await currentWorker.recognize(canvas);
    report('Hotovo', 1);
    return result?.data?.text || '';
  }

  global.L2Ocr = {
    preprocessToCanvas,
    recognizeCanvas,
  };
})(window);
