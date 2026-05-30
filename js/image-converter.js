// ── IMAGE CONVERTER ────────────────────────────────────
// Uses Canvas API (built-in) + browser-image-compression library

async function convertImage() {
  const file = selectedFiles['image'];
  if (!file) { showNotif('⚠️ Please select an image first!', true); return; }

  const format = document.getElementById('img-format').value;
  const quality = parseInt(document.getElementById('img-quality').value) / 100;
  const maxWidth = parseInt(document.getElementById('img-width').value) || 0;
  const maxHeight = parseInt(document.getElementById('img-height').value) || 0;

  const extMap = {
    'image/webp': 'webp', 'image/jpeg': 'jpg',
    'image/png': 'png', 'image/gif': 'gif', 'image/bmp': 'bmp'
  };
  const ext = extMap[format] || 'webp';
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const outName = baseName + '_converted.' + ext;

  showProgress('image', 'Converting image...');
  setProgress('image', 20);

  try {
    const bitmap = await createImageBitmap(file);
    setProgress('image', 40);

    let targetW = bitmap.width;
    let targetH = bitmap.height;

    if (maxWidth > 0 && targetW > maxWidth) {
      targetH = Math.round(targetH * (maxWidth / targetW));
      targetW = maxWidth;
    }
    if (maxHeight > 0 && targetH > maxHeight) {
      targetW = Math.round(targetW * (maxHeight / targetH));
      targetH = maxHeight;
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');

    // White background for JPEG/BMP (no transparency support)
    if (format === 'image/jpeg' || format === 'image/bmp') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    setProgress('image', 70);

    // Convert to blob
    const blob = await new Promise((resolve, reject) => {
      // PNG and GIF don't use quality param in canvas
      const q = (format === 'image/png' || format === 'image/gif') ? undefined : quality;
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('Canvas toBlob failed')), format, q);
    });

    setProgress('image', 95);
    const url = URL.createObjectURL(blob);
    hideProgress('image');

    const savedPct = Math.round((1 - blob.size / file.size) * 100);
    const sign = savedPct > 0 ? '-' + savedPct + '%' : '+' + Math.abs(savedPct) + '%';
    showOutput('image', outName, formatBytes(blob.size), url, format, sign + ' size');
    showNotif('✓ Image converted to ' + ext.toUpperCase() + '!');
  } catch (err) {
    hideProgress('image');
    showNotif('❌ Conversion failed: ' + err.message, true);
    console.error(err);
  }
}

// ── IMAGE COMPRESSOR ───────────────────────────────────
// Uses browser-image-compression for smart size targeting

async function compressImage() {
  const file = selectedFiles['compress'];
  if (!file) { showNotif('⚠️ Please select an image first!', true); return; }

  const targetKB = parseInt(document.getElementById('compress-target-kb').value) || 0;
  const quality = parseInt(document.getElementById('compress-quality').value) / 100;
  const maxWidthPx = parseInt(document.getElementById('compress-width').value) || 1920;
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const ext = file.name.split('.').pop().toLowerCase();
  const outName = baseName + '_compressed.' + ext;

  showProgress('compress', 'Compressing image...');
  setProgress('compress', 10);

  try {
    const options = {
      maxSizeMB: targetKB > 0 ? targetKB / 1024 : undefined,
      maxWidthOrHeight: maxWidthPx,
      useWebWorker: true,
      initialQuality: quality,
      onProgress: (p) => setProgress('compress', p * 0.9),
    };

    // If no target KB, use quality-based
    if (targetKB <= 0) {
      delete options.maxSizeMB;
    }

    const compressed = await imageCompression(file, options);
    setProgress('compress', 95);

    const url = URL.createObjectURL(compressed);
    const saved = file.size - compressed.size;
    const savedPct = Math.round((saved / file.size) * 100);

    // Show size visual
    document.getElementById('size-original').textContent = formatBytes(file.size);
    document.getElementById('size-compressed').textContent = formatBytes(compressed.size);
    document.getElementById('size-vis').style.display = 'grid';
    document.getElementById('saved-badge').textContent =
      `🎉 Saved ${formatBytes(saved)} — ${savedPct}% smaller!`;
    document.getElementById('saved-badge-wrap').style.display = 'block';

    hideProgress('compress');

    // Output
    const output = document.getElementById('output-compress');
    output.innerHTML = `
      <div class="output-file">
        <div class="output-file-icon">🗜️</div>
        <div class="output-file-info">
          <div class="output-file-name">${outName}</div>
          <div class="output-file-meta">${formatBytes(compressed.size)} · ${savedPct}% smaller</div>
        </div>
        <a href="${url}" download="${outName}" class="download-btn">↓ Download</a>
      </div>
    `;
    output.classList.add('visible');
    addRecent(outName, 'compress', formatBytes(compressed.size));
    showNotif(`✓ Compressed by ${savedPct}%! (${formatBytes(file.size)} → ${formatBytes(compressed.size)})`);
  } catch (err) {
    hideProgress('compress');
    showNotif('❌ Compression failed: ' + err.message, true);
    console.error(err);
  }
}
