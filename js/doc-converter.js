// ── DOCUMENT CONVERTER ─────────────────────────────────
// Uses mammoth.js (DOCX→HTML/text) and pdf-lib (TXT→PDF, PDF info)

async function convertDoc() {
  const file = selectedFiles['doc'];
  if (!file) { showNotif('⚠️ Please select a document first!', true); return; }

  const mode = document.getElementById('doc-mode').value;

  showProgress('doc', 'Processing document...');
  setProgress('doc', 10);

  try {
    if (mode === 'docx-html') {
      await docxToHtml(file);
    } else if (mode === 'docx-txt') {
      await docxToText(file);
    } else if (mode === 'txt-pdf') {
      await txtToPdf(file);
    } else if (mode === 'pdf-info') {
      await pdfInfo(file);
    }
  } catch (err) {
    hideProgress('doc');
    showNotif('❌ Conversion failed: ' + err.message, true);
    console.error(err);
  }
}

// DOCX → HTML
async function docxToHtml(file) {
  if (!file.name.match(/\.docx?$/i)) {
    hideProgress('doc');
    showNotif('⚠️ Please select a .docx file for this conversion.', true);
    return;
  }

  const arrayBuffer = await file.arrayBuffer();
  setProgress('doc', 40);

  const result = await mammoth.convertToHtml({ arrayBuffer });
  setProgress('doc', 80);

  if (result.messages.length) {
    console.warn('Mammoth warnings:', result.messages);
  }

  const styledHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${file.name.replace(/\.[^.]+$/, '')}</title>
<style>
  body { font-family: Georgia, serif; max-width: 800px; margin: 2rem auto; padding: 0 2rem; line-height: 1.7; color: #222; }
  h1,h2,h3,h4 { font-family: Arial, sans-serif; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  td, th { border: 1px solid #ccc; padding: 0.5rem; }
  img { max-width: 100%; }
</style>
</head>
<body>
${result.value}
</body>
</html>`;

  setProgress('doc', 95);
  hideProgress('doc');

  const baseName = file.name.replace(/\.[^.]+$/, '');
  showHtmlOutput('doc', baseName + '.html', styledHtml);
  showNotif('✓ DOCX converted to HTML!');
}

// DOCX → Plain Text
async function docxToText(file) {
  if (!file.name.match(/\.docx?$/i)) {
    hideProgress('doc');
    showNotif('⚠️ Please select a .docx file for this conversion.', true);
    return;
  }

  const arrayBuffer = await file.arrayBuffer();
  setProgress('doc', 40);

  const result = await mammoth.extractRawText({ arrayBuffer });
  setProgress('doc', 85);

  const baseName = file.name.replace(/\.[^.]+$/, '');
  hideProgress('doc');
  showTextOutput('doc', baseName + '.txt', result.value, 'EXTRACTED TEXT');
  showNotif('✓ Text extracted from DOCX!');
}

// Sanitize text to only WinAnsi-encodable characters (U+0020–U+00FF).
// pdf-lib's standard fonts (Helvetica etc.) use WinAnsi encoding and will
// throw on any character outside that range — emoji, CJK, control chars, etc.
function sanitizeForPdf(str) {
  const replacements = {
    '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"',
    '\u2013': '-', '\u2014': '--', '\u2026': '...',
    '\u00A0': ' ', '\u2022': '-',  '\u25CF': 'o',
    '\u2122': '(TM)', '\u00AE': '(R)', '\u00A9': '(C)',
    '\u20AC': 'EUR', '\u2192': '->', '\u2190': '<-',
  };
  return Array.from(str).map(ch => {
    if (replacements[ch]) return replacements[ch];
    const code = ch.codePointAt(0);
    // Keep tab / newline / carriage-return
    if (code === 0x09 || code === 0x0A || code === 0x0D) return ch;
    // Strip other control characters
    if (code < 0x20) return '';
    // WinAnsi printable range
    if (code <= 0xFF) return ch;
    // Anything else (emoji, CJK, arrows, …) → question mark
    return '?';
  }).join('');
}

// TXT → PDF
async function txtToPdf(file) {
  if (!file.name.match(/\.(txt|html?|md)$/i) && file.type && !file.type.startsWith('text/')) {
    // Try anyway — read as text
  }

  const rawText = await file.text();
  const text = sanitizeForPdf(rawText);   // strip un-encodable chars before pdf-lib touches them
  setProgress('doc', 30);

  // Dynamically load pdf-lib
  if (!window.PDFLib) {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  const { PDFDocument, StandardFonts, rgb, PageSizes } = window.PDFLib;
  setProgress('doc', 50);

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSize = 12;
  const lineHeight = fontSize * 1.5;
  const margin = 60;

  const pageWidth = PageSizes.A4[0];
  const pageHeight = PageSizes.A4[1];
  const usableWidth = pageWidth - margin * 2;
  const usableHeight = pageHeight - margin * 2;
  const linesPerPage = Math.floor(usableHeight / lineHeight);

  // Word-wrap lines
  const rawLines = text.split('\n');
  const wrappedLines = [];
  for (const raw of rawLines) {
    if (raw.trim() === '') { wrappedLines.push(''); continue; }
    let line = '';
    for (const word of raw.split(' ')) {
      const test = line ? line + ' ' + word : word;
      const w = font.widthOfTextAtSize(test, fontSize);
      if (w > usableWidth && line) {
        wrappedLines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) wrappedLines.push(line);
  }

  setProgress('doc', 65);

  // Paginate
  for (let i = 0; i < wrappedLines.length; i += linesPerPage) {
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    const chunk = wrappedLines.slice(i, i + linesPerPage);
    chunk.forEach((line, idx) => {
      const y = pageHeight - margin - (idx * lineHeight);
      page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.1) });
    });
  }

  setProgress('doc', 90);
  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  hideProgress('doc');
  const baseName = file.name.replace(/\.[^.]+$/, '');
  showOutput('doc', baseName + '.pdf', formatBytes(blob.size), url, 'application/pdf', 'PDF Document');
  showNotif('✓ Text file converted to PDF!');
}

// PDF → Info / Text extract
async function pdfInfo(file) {
  if (!file.name.match(/\.pdf$/i) && file.type !== 'application/pdf') {
    hideProgress('doc');
    showNotif('⚠️ Please select a .pdf file for this operation.', true);
    return;
  }

  if (!window.PDFLib) {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  const arrayBuffer = await file.arrayBuffer();
  setProgress('doc', 50);

  const { PDFDocument } = window.PDFLib;
  let pdfDoc;
  try {
    pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
  } catch (loadErr) {
    hideProgress('doc');
    showNotif('⚠️ Could not parse PDF — it may be encrypted or corrupted.', true);
    return;
  }

  const pageCount = pdfDoc.getPageCount();
  const title = pdfDoc.getTitle() || '(no title)';
  const author = pdfDoc.getAuthor() || '(unknown)';
  const subject = pdfDoc.getSubject() || '(none)';
  const creator = pdfDoc.getCreator() || '(unknown)';
  const producer = pdfDoc.getProducer() || '(unknown)';
  const creationDate = pdfDoc.getCreationDate()?.toLocaleDateString() || '(unknown)';

  setProgress('doc', 90);

  const info = `PDF Information Report
========================
File: ${file.name}
File Size: ${formatBytes(file.size)}

Document Properties:
  Title:        ${title}
  Author:       ${author}
  Subject:      ${subject}
  Creator:      ${creator}
  Producer:     ${producer}
  Created:      ${creationDate}
  Pages:        ${pageCount}

Note: Full text extraction from PDFs requires a more advanced library 
(e.g. PDF.js). For now, this report shows document metadata and 
properties. You can open the PDF in your browser's built-in viewer 
to read the content.
`;

  hideProgress('doc');
  const baseName = file.name.replace(/\.[^.]+$/, '');
  showTextOutput('doc', baseName + '_info.txt', info, 'PDF METADATA');
  showNotif(`✓ PDF has ${pageCount} page${pageCount > 1 ? 's' : ''} — metadata extracted!`);
}
