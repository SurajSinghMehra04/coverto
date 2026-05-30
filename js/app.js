// ── APP INIT ───────────────────────────────────────────
// FFmpeg 0.11.x loads via classic script tag (UMD) inside loadFFmpeg().
// We kick it off in the background after page render so it's ready faster.

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    loadFFmpeg().catch(err => {
      console.warn('FFmpeg background preload failed:', err.message);
      const status = document.getElementById('lib-status');
      if (status) status.textContent = '⚠️ FFmpeg could not load — check your connection. Audio/video will retry when you click Convert.';
    });
  }, 2000);
});
