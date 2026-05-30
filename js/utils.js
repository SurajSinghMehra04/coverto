// ── UTILS ──────────────────────────────────────────────

const selectedFiles = {};
const recentConversions = [];

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function getIcon(type) {
  return { image: '🖼️', audio: '🎵', video: '🎬', doc: '📄', compress: '🗜️' }[type] || '📁';
}

function showNotif(msg, isError = false) {
  const n = document.getElementById('notif');
  n.textContent = msg;
  n.className = 'notif show' + (isError ? ' error' : '');
  clearTimeout(n._t);
  n._t = setTimeout(() => n.classList.remove('show'), 4000);
}

// Tab switching
function switchTab(tab, btn) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.tool-panel').forEach(p => p.classList.remove('active'));
  document.getElementById('panel-' + tab).classList.add('active');
}

// Drag & drop
function handleDrag(e, type) {
  e.preventDefault();
  document.getElementById('dropzone-' + type).classList.add('drag-over');
}
function handleDragLeave(type) {
  document.getElementById('dropzone-' + type).classList.remove('drag-over');
}
function handleDrop(e, type) {
  e.preventDefault();
  document.getElementById('dropzone-' + type).classList.remove('drag-over');
  if (e.dataTransfer.files.length) processFile(e.dataTransfer.files[0], type);
}

function handleFileSelect(input, type) {
  if (input.files.length) processFile(input.files[0], type);
}

function processFile(file, type) {
  selectedFiles[type] = file;
  const zone = document.getElementById('dropzone-' + type);
  const title = document.getElementById('dz-' + type + '-title');
  const sub = document.getElementById('dz-' + type + '-sub');
  if (title) title.textContent = file.name;
  if (sub) sub.textContent = formatBytes(file.size) + ' · Ready to convert';
  zone.classList.add('file-loaded');
  // clear previous output
  const out = document.getElementById('output-' + type);
  if (out) { out.innerHTML = ''; out.classList.remove('visible'); }
}

// Progress helpers
function showProgress(type, label) {
  const prog = document.getElementById('prog-' + type);
  const lbl = document.getElementById('prog-' + type + '-label');
  if (lbl) lbl.textContent = label || 'Processing...';
  prog.classList.add('visible');
  setProgress(type, 0);
}

function setProgress(type, pct) {
  const fill = document.getElementById('prog-' + type + '-fill');
  const pctEl = document.getElementById('prog-' + type + '-pct');
  if (fill) fill.style.width = pct + '%';
  if (pctEl) pctEl.textContent = Math.round(pct) + '%';
}

function hideProgress(type) {
  document.getElementById('prog-' + type).classList.remove('visible');
}

// Output renderer
function showOutput(type, fileName, fileSize, downloadUrl, mimeType, extraInfo) {
  const output = document.getElementById('output-' + type);
  const safeUrl = downloadUrl;
  output.innerHTML = `
    <div style="font-family:var(--font-head);font-weight:700;font-size:0.85rem;color:var(--muted);margin-bottom:0.5rem;">OUTPUT FILE</div>
    <div class="output-file">
      <div class="output-file-icon">${getIcon(type)}</div>
      <div class="output-file-info">
        <div class="output-file-name">${fileName}</div>
        <div class="output-file-meta">${fileSize}${extraInfo ? ' · ' + extraInfo : ''} · Converted just now</div>
      </div>
      <a href="${safeUrl}" download="${fileName}" class="download-btn">↓ Download</a>
    </div>
  `;
  output.classList.add('visible');
  addRecent(fileName, type, fileSize);
}

function showTextOutput(type, fileName, content, label) {
  const output = document.getElementById('output-' + type);
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  output.innerHTML = `
    <div style="font-family:var(--font-head);font-weight:700;font-size:0.85rem;color:var(--muted);margin-bottom:0.5rem;">${label || 'OUTPUT'}</div>
    <div class="output-file">
      <div class="output-file-icon">📄</div>
      <div class="output-file-info">
        <div class="output-file-name">${fileName}</div>
        <div class="output-file-meta">${formatBytes(blob.size)} · Ready</div>
      </div>
      <a href="${url}" download="${fileName}" class="download-btn">↓ Download</a>
    </div>
    <div style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:1rem;max-height:200px;overflow-y:auto;font-size:0.8rem;color:var(--muted);white-space:pre-wrap;word-break:break-word;margin-top:0.5rem;">${escapeHtml(content.substring(0, 2000))}${content.length > 2000 ? '\n\n... (truncated, download for full content)' : ''}</div>
  `;
  output.classList.add('visible');
  addRecent(fileName, type, formatBytes(blob.size));
}

function showHtmlOutput(type, fileName, htmlContent) {
  const output = document.getElementById('output-' + type);
  const blob = new Blob([htmlContent], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  output.innerHTML = `
    <div style="font-family:var(--font-head);font-weight:700;font-size:0.85rem;color:var(--muted);margin-bottom:0.5rem;">OUTPUT FILE</div>
    <div class="output-file">
      <div class="output-file-icon">🌐</div>
      <div class="output-file-info">
        <div class="output-file-name">${fileName}</div>
        <div class="output-file-meta">${formatBytes(blob.size)} · HTML Document</div>
      </div>
      <a href="${url}" download="${fileName}" class="download-btn">↓ Download</a>
    </div>
    <iframe src="${url}" style="width:100%;height:200px;border:1px solid var(--border);border-radius:10px;margin-top:0.5rem;background:#fff;" sandbox="allow-same-origin"></iframe>
  `;
  output.classList.add('visible');
  addRecent(fileName, type, formatBytes(blob.size));
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function addRecent(name, type, size) {
  recentConversions.unshift({ name, type, size, time: 'just now' });
  if (recentConversions.length > 6) recentConversions.pop();
  renderRecent();
}

function renderRecent() {
  const list = document.getElementById('recent-list');
  const empty = document.getElementById('recent-empty');
  if (!list) return;
  if (!recentConversions.length) { empty.style.display = 'block'; list.innerHTML = ''; return; }
  empty.style.display = 'none';
  list.innerHTML = recentConversions.map(r => `
    <div style="display:flex;align-items:center;gap:0.8rem;background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:0.7rem 1rem;margin-bottom:0.5rem;">
      <span style="font-size:1.1rem;">${getIcon(r.type)}</span>
      <div style="flex:1;min-width:0;">
        <div style="font-size:0.85rem;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${r.name}</div>
        <div style="font-size:0.72rem;color:var(--muted);">${r.size} · ${r.time}</div>
      </div>
      <span style="font-size:0.7rem;background:rgba(61,255,160,0.1);color:var(--green);border:1px solid rgba(61,255,160,0.2);padding:0.2rem 0.5rem;border-radius:5px;text-transform:uppercase;letter-spacing:0.05em;">${r.type}</span>
    </div>
  `).join('');
}

// FAQ toggle
function toggleFAQ(btn) {
  btn.parentElement.classList.toggle('open');
}

// Smooth nav scroll
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', e => {
    e.preventDefault();
    const t = document.querySelector(a.getAttribute('href'));
    if (t) t.scrollIntoView({ behavior: 'smooth' });
  });
});
