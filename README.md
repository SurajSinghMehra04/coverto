# Converto — Universal File Converter

A fully functional, privacy-first file converter. Everything runs in your browser — no server, no uploads.

---

## Deploy on GitHub Pages

### Step 1 — Push to GitHub
1. Extract this ZIP
2. Create a new repo on github.com (e.g. `converto`)
3. Upload all files — **make sure `sw.js` is in the root** alongside `index.html`

### Step 2 — Enable Pages
1. Go to your repo → **Settings → Pages**
2. Source: **Deploy from a branch**
3. Branch: **main** / root → Save

### Step 3 — First visit note
On the very first page load the service worker installs and the page reloads automatically once. After that, everything works including audio/video conversion. This is normal and only happens once per device.

Your site will be at: `https://yourusername.github.io/converto`

> **Why the service worker?**  
> GitHub Pages cannot set HTTP headers. FFmpeg.wasm needs `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers for SharedArrayBuffer. The included `sw.js` injects these headers at the browser level — the standard community workaround.

---

## Deploy on Render

### Step 1 — Push to GitHub
Push the extracted folder contents to a GitHub repo.

### Step 2 — Create Static Site on Render
1. Go to [render.com](https://render.com) → **New → Static Site**
2. Connect your GitHub repo
3. Settings:
   - **Build command:** *(leave blank)*
   - **Publish directory:** `.`
4. Click **Create Static Site**

The included `render.yaml` automatically configures the required COOP/COEP headers — no manual setup needed.

Your site will be at: `https://converto.onrender.com` (or your custom name)

---

## What Actually Works

| Feature | Engine | Notes |
|---|---|---|
| Image conversion (JPG/PNG/WebP/BMP/GIF) | Canvas API | Instant, no loading |
| Image compression (target KB) | browser-image-compression | Smart quality iteration |
| Audio conversion (MP3/WAV/OGG/FLAC/AAC) | FFmpeg.wasm 0.11.6 | ~10s first load, then cached |
| Video conversion (MP4/WebM/AVI/MOV/GIF) | FFmpeg.wasm 0.11.6 | CPU-intensive, best under 200MB |
| DOCX → HTML / Plain Text | mammoth.js | Full fidelity |
| TXT → PDF | pdf-lib | Paginated, word-wrapped |
| PDF metadata extraction | pdf-lib | Title, author, page count |

---

## File Structure

```
converto/
├── index.html              ← Main app
├── sw.js                   ← Service worker (GitHub Pages COOP/COEP fix)
├── netlify.toml            ← Netlify header config
├── render.yaml             ← Render header config
├── css/
│   └── style.css
└── js/
    ├── utils.js
    ├── image-converter.js
    ├── audio-video-converter.js
    └── doc-converter.js
```

---

## License
MIT — free to use, fork, and deploy.
