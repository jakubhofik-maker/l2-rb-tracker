(function (global) {
  'use strict';

  let currentWorker = null;
  let currentWorkerLang = null;

  /**
   * Draws preprocessed image (optionally cropped) onto targetCanvas.
   * preset: 'dark_ui_soft' | 'dark_ui' | 'light_ui' | 'color_auto'
   */
  function preprocessToCanvas(sourceImg, targetCanvas, options) {
    const preset = options?.preset || 'dark_ui_soft';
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

    // Upscale game screenshots so small dots/colons/hyphens survive OCR cleanly
    let scale = 3.0;
    if (sw > 1100 || sh > 800) scale = 2.2;
    if (sw > 1600 || sh > 1100) scale = 1.6;
    if (sw > 2400 || sh > 1500) scale = 1.2;

    const maxDim = 3200;
    if (sw * scale > maxDim) scale = maxDim / sw;
    if (sh * scale > maxDim) scale = Math.min(scale, maxDim / sh);

    const pad = 24;
    const drawW = Math.max(1, Math.round(sw * scale));
    const drawH = Math.max(1, Math.round(sh * scale));
    const tw = drawW + pad * 2;
    const th = drawH + pad * 2;

    targetCanvas.width = tw;
    targetCanvas.height = th;
    const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });

    // Fill padding with white for inverted modes (helps Tesseract read edge columns)
    ctx.fillStyle = preset === 'color_auto' ? '#000000' : '#ffffff';
    ctx.fillRect(0, 0, tw, th);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceImg, sx, sy, sw, sh, pad, pad, drawW, drawH);

    if (preset === 'color_auto') {
      return targetCanvas;
    }

    // Only process the inner image area (leave clean white padding border)
    const imgData = ctx.getImageData(pad, pad, drawW, drawH);
    const d = imgData.data;

    // Gentle 3x3 sharpen on luminance before inversion helps crisp up thin L2 font strokes
    if (preset === 'dark_ui_soft' || preset === 'dark_ui') {
      const copy = new Uint8ClampedArray(d);
      const w4 = drawW * 4;
      const amount = 0.45;
      for (let y = 1; y < drawH - 1; y++) {
        for (let x = 1; x < drawW - 1; x++) {
          const idx = y * w4 + x * 4;
          for (let c = 0; c < 3; c++) {
            const center = copy[idx + c];
            const neighbors =
              copy[idx - 4 + c] +
              copy[idx + 4 + c] +
              copy[idx - w4 + c] +
              copy[idx + w4 + c];
            const sharp = center * (1 + 4 * amount) - neighbors * amount;
            d[idx + c] = sharp < 0 ? 0 : sharp > 255 ? 255 : sharp;
          }
        }
      }
    }

    if (preset === 'dark_ui_soft') {
      // Soft grayscale inversion tuned for L2 dark UI:
      // Kills dark window background completely while preserving antialiasing on ':', '-', '.'
      const bgCut = Math.max(25, Math.min(140, Math.round(threshold * 0.52)));
      const fgCut = Math.max(bgCut + 35, Math.min(245, Math.round(threshold * 1.15)));
      const span = fgCut - bgCut;

      for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxCh = Math.max(r, g, b);
        // Favor maxCh so orange boss names & red "Dead" stay crisp and readable
        const signal = 0.45 * lum + 0.55 * maxCh;

        let norm = (signal - bgCut) / span;
        if (norm < 0) norm = 0;
        else if (norm > 1) norm = 1;
        // Slight gamma boost makes thin punctuation darker
        norm = Math.pow(norm, 0.78);
        const val = Math.round((1 - norm) * 255);
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
      }
    } else if (preset === 'dark_ui') {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxCh = Math.max(r, g, b);
        const signal = 0.5 * lum + 0.5 * maxCh;
        const val = signal >= threshold ? 0 : 255;
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
      }
    } else if (preset === 'light_ui') {
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const val = lum <= threshold ? 0 : 255;
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
      }
    }

    ctx.putImageData(imgData, pad, pad);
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
        tessedit_pageseg_mode: '6', // Uniform block of text (tables/lists)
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
