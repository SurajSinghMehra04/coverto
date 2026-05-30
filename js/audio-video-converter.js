// ── AUDIO / VIDEO CONVERTER ────────────────────────────
// Uses @ffmpeg/ffmpeg@0.11.x — the last version that works cross-origin
// without SharedArrayBuffer worker restrictions.
// Loaded via classic script tag (UMD), not ESM import.

let ffmpegInstance = null;
let ffmpegLoading = false;
let ffmpegReady = false;

function updateBanner(msg) {
  const status = document.getElementById('lib-status');
  if (status) status.textContent = msg;
}

async function loadFFmpeg() {
  if (ffmpegReady) return ffmpegInstance;
  if (ffmpegLoading) {
    return new Promise((resolve, reject) => {
      const check = setInterval(() => {
        if (ffmpegReady)  { clearInterval(check); resolve(ffmpegInstance); }
        if (!ffmpegLoading && !ffmpegReady) { clearInterval(check); reject(new Error('FFmpeg failed to load')); }
      }, 250);
    });
  }

  ffmpegLoading = true;
  const banner = document.getElementById('lib-banner');
  if (banner) banner.classList.remove('hidden');
  updateBanner('Loading FFmpeg engine… (first load ~10 s, then cached)');

  // Load the 0.11.x UMD bundle — it spawns workers from a blob, avoiding
  // all cross-origin Worker restrictions.
  await loadScript('https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.11.6/dist/ffmpeg.min.js');

  const { createFFmpeg, fetchFile } = window.FFmpegLib || FFmpeg;
  window._fetchFile = fetchFile;

  const ffmpeg = createFFmpeg({
    log: true,
    corePath: 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.11.0/dist/ffmpeg-core.js',
    progress: ({ ratio }) => {
      window._ffmpegProgress = Math.min(ratio * 100, 99);
    },
  });

  await ffmpeg.load();

  ffmpegInstance = ffmpeg;
  ffmpegReady  = true;
  ffmpegLoading = false;

  updateBanner('✓ FFmpeg ready — audio & video conversion enabled.');
  setTimeout(() => { if (banner) banner.classList.add('hidden'); }, 3000);
  return ffmpeg;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.onload  = resolve;
    s.onerror = () => reject(new Error('Failed to load script: ' + src));
    document.head.appendChild(s);
  });
}

// ── AUDIO CONVERSION ──────────────────────────────────

async function convertAudio() {
  const file = selectedFiles['audio'];
  if (!file) { showNotif('⚠️ Please select an audio file first!', true); return; }

  const format   = document.getElementById('audio-format').value;
  const quality  = document.getElementById('audio-quality').value;
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const outName  = baseName + '_converted.' + format;

  showProgress('audio', 'Loading FFmpeg engine…');
  setProgress('audio', 5);

  let ffmpeg;
  try {
    ffmpeg = await loadFFmpeg();
  } catch (err) {
    hideProgress('audio');
    showNotif('❌ Could not load FFmpeg: ' + err.message, true);
    return;
  }

  showProgress('audio', 'Converting audio…');
  setProgress('audio', 15);

  try {
    const inputExt  = file.name.split('.').pop();
    const inputName = 'input.' + inputExt;

    ffmpeg.FS('writeFile', inputName, await window._fetchFile(file));
    setProgress('audio', 30);

    let args = ['-i', inputName];
    if (format === 'mp3')  args = args.concat(['-codec:a', 'libmp3lame', '-q:a', quality]);
    else if (format === 'ogg')  args = args.concat(['-codec:a', 'libvorbis', '-q:a', quality]);
    else if (format === 'wav')  args = args.concat(['-codec:a', 'pcm_s16le']);
    else if (format === 'flac') args = args.concat(['-codec:a', 'flac']);
    else if (format === 'aac')  args = args.concat(['-codec:a', 'aac', '-b:a', '192k']);
    args.push(outName);

    window._ffmpegProgress = 0;
    const iv = setInterval(() => setProgress('audio', 30 + (window._ffmpegProgress || 0) * 0.65), 300);
    await ffmpeg.run(...args);
    clearInterval(iv);
    setProgress('audio', 98);

    const data = ffmpeg.FS('readFile', outName);
    const mimeMap = { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac' };
    const blob = new Blob([data.buffer], { type: mimeMap[format] || 'audio/mpeg' });
    const url  = URL.createObjectURL(blob);

    try { ffmpeg.FS('unlink', inputName); ffmpeg.FS('unlink', outName); } catch(e) {}

    hideProgress('audio');
    showOutput('audio', outName, formatBytes(blob.size), url, mimeMap[format]);

    // Inline player
    const output = document.getElementById('output-audio');
    const p = document.createElement('div');
    p.style.marginTop = '0.75rem';
    p.innerHTML = `<audio controls src="${url}" style="width:100%;border-radius:8px;"></audio>`;
    output.appendChild(p);

    showNotif('✓ Audio converted to ' + format.toUpperCase() + '!');
  } catch (err) {
    hideProgress('audio');
    showNotif('❌ Audio conversion failed: ' + err.message, true);
    console.error(err);
  }
}

// ── VIDEO CONVERSION ──────────────────────────────────

async function convertVideo() {
  const file = selectedFiles['video'];
  if (!file) { showNotif('⚠️ Please select a video file first!', true); return; }

  const format   = document.getElementById('video-format').value;
  const crf      = document.getElementById('video-crf').value;
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const outName  = baseName + '_converted.' + format;

  showProgress('video', 'Loading FFmpeg engine…');
  setProgress('video', 5);

  let ffmpeg;
  try {
    ffmpeg = await loadFFmpeg();
  } catch (err) {
    hideProgress('video');
    showNotif('❌ Could not load FFmpeg: ' + err.message, true);
    return;
  }

  showProgress('video', 'Converting video (this may take a while)…');
  setProgress('video', 10);

  try {
    const inputExt  = file.name.split('.').pop();
    const inputName = 'input.' + inputExt;

    setProgress('video', 12);
    ffmpeg.FS('writeFile', inputName, await window._fetchFile(file));
    setProgress('video', 20);

    let args = ['-i', inputName];

    if (format === 'gif') {
      // Two-pass GIF with palette
      const pal = 'palette.png';
      await ffmpeg.run('-i', inputName, '-vf', 'fps=10,scale=480:-1:flags=lanczos,palettegen', pal);
      window._ffmpegProgress = 0;
      const iv = setInterval(() => setProgress('video', 20 + (window._ffmpegProgress || 0) * 0.75), 400);
      await ffmpeg.run('-i', inputName, '-i', pal, '-filter_complex',
        'fps=10,scale=480:-1:flags=lanczos[x];[x][1:v]paletteuse', outName);
      clearInterval(iv);
      try { ffmpeg.FS('unlink', pal); } catch(e) {}
    } else {
      if (format === 'mp4')  args = args.concat(['-c:v', 'libx264', '-crf', crf, '-preset', 'fast', '-c:a', 'aac', '-b:a', '128k']);
      else if (format === 'webm') args = args.concat(['-c:v', 'libvpx', '-crf', crf, '-b:v', '0', '-c:a', 'libvorbis']);
      else if (format === 'avi')  args = args.concat(['-c:v', 'libx264', '-crf', crf, '-c:a', 'mp3']);
      else if (format === 'mov')  args = args.concat(['-c:v', 'libx264', '-crf', crf, '-c:a', 'aac']);
      else if (format === 'mkv')  args = args.concat(['-c:v', 'libx264', '-crf', crf, '-c:a', 'aac']);
      else args = args.concat(['-c', 'copy']);
      args.push(outName);

      window._ffmpegProgress = 0;
      const iv = setInterval(() => setProgress('video', 20 + (window._ffmpegProgress || 0) * 0.75), 400);
      await ffmpeg.run(...args);
      clearInterval(iv);
    }

    setProgress('video', 98);

    const data = ffmpeg.FS('readFile', outName);
    const mimeMap = { mp4: 'video/mp4', webm: 'video/webm', avi: 'video/avi', mov: 'video/quicktime', mkv: 'video/x-matroska', gif: 'image/gif' };
    const blob = new Blob([data.buffer], { type: mimeMap[format] || 'video/mp4' });
    const url  = URL.createObjectURL(blob);

    try { ffmpeg.FS('unlink', inputName); ffmpeg.FS('unlink', outName); } catch(e) {}

    hideProgress('video');
    showOutput('video', outName, formatBytes(blob.size), url, mimeMap[format]);

    // Inline player (not for GIF)
    if (format !== 'gif') {
      const output = document.getElementById('output-video');
      const p = document.createElement('div');
      p.style.marginTop = '0.75rem';
      p.innerHTML = `<video controls src="${url}" style="width:100%;border-radius:8px;max-height:240px;background:#000;"></video>`;
      output.appendChild(p);
    }

    showNotif('✓ Video converted to ' + format.toUpperCase() + '!');
  } catch (err) {
    hideProgress('video');
    showNotif('❌ Video conversion failed: ' + err.message, true);
    console.error(err);
  }
}
