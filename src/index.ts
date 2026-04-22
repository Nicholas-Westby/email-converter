import { simpleParser, type ParsedMail, type AddressObject, type Attachment } from 'mailparser';
import { chromium } from 'playwright';

export type OutputFormat = 'pdf' | 'png';

export async function convertEml(eml: Buffer, format: OutputFormat): Promise<Buffer> {
  const parsed = await simpleParser(eml);
  const html = buildHtml(parsed);

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 900, height: 1200 } });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});

    if (format === 'pdf') {
      return await page.pdf({
        format: 'Letter',
        margin: { top: '15mm', right: '12mm', bottom: '15mm', left: '12mm' },
        printBackground: true,
      });
    }
    return await page.screenshot({ fullPage: true, type: 'png' });
  } finally {
    await browser.close();
  }
}

function buildHtml(parsed: ParsedMail): string {
  const attachments = parsed.attachments || [];
  const consumedCids = new Set<string>();
  const bodyHtml = renderBody(parsed, attachments, consumedCids);
  const headerHtml = renderHeader(parsed);
  const unreferenced = attachments.filter((a) => !a.cid || !consumedCids.has(a.cid));
  const attachmentsHtml = renderAttachments(unreferenced);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  :root { color-scheme: light; }
  html, body { margin: 0; padding: 0; background: #ffffff; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    color: #202124;
    padding: 28px 32px;
    font-size: 14px;
    line-height: 1.5;
  }
  .eml-header {
    border-bottom: 1px solid #dadce0;
    padding-bottom: 16px;
    margin-bottom: 20px;
  }
  .eml-subject {
    font-size: 20px;
    font-weight: 500;
    color: #202124;
    margin: 0 0 10px 0;
    word-break: break-word;
  }
  .eml-meta {
    font-size: 13px;
    color: #5f6368;
    line-height: 1.7;
  }
  .eml-meta .label {
    display: inline-block;
    min-width: 48px;
    color: #3c4043;
    font-weight: 500;
  }
  .eml-meta .value {
    color: #202124;
    word-break: break-word;
  }
  .eml-body {
    font-size: 14px;
    line-height: 1.5;
    color: #202124;
    word-wrap: break-word;
  }
  .eml-body img { max-width: 100%; height: auto; }
  .eml-body table { max-width: 100%; }
  .eml-body blockquote {
    border-left: 2px solid #dadce0;
    margin: 8px 0;
    padding-left: 12px;
    color: #5f6368;
  }
  .eml-body pre {
    white-space: pre-wrap;
    word-wrap: break-word;
    font-family: 'SF Mono', Menlo, Consolas, monospace;
  }
  .eml-attachments {
    margin-top: 28px;
    padding-top: 16px;
    border-top: 1px solid #dadce0;
  }
  .eml-attachments-title {
    font-size: 13px;
    font-weight: 500;
    color: #3c4043;
    margin-bottom: 12px;
  }
  .eml-attachment {
    margin-bottom: 16px;
  }
  .eml-attachment-name {
    font-size: 12px;
    color: #5f6368;
    margin-bottom: 4px;
  }
  .eml-attachment img {
    max-width: 100%;
    height: auto;
    border: 1px solid #dadce0;
    border-radius: 4px;
  }
</style>
</head>
<body>
${headerHtml}
<div class="eml-body">${bodyHtml}</div>
${attachmentsHtml}
</body>
</html>`;
}

function renderAttachments(atts: Attachment[]): string {
  if (atts.length === 0) return '';
  const items = atts.map((a) => {
    const name = escapeHtml(a.filename || a.cid || '(unnamed)');
    const sizeKb = Math.round((a.size || a.content.length) / 1024);
    const isImage = (a.contentType || '').startsWith('image/');
    const preview = isImage
      ? `<img src="data:${a.contentType};base64,${a.content.toString('base64')}" alt="${name}">`
      : '';
    return `<div class="eml-attachment">
  <div class="eml-attachment-name">${name} &middot; ${sizeKb} KB</div>
  ${preview}
</div>`;
  });
  return `<div class="eml-attachments">
  <div class="eml-attachments-title">Attachments (${atts.length})</div>
  ${items.join('\n')}
</div>`;
}

function renderHeader(parsed: ParsedMail): string {
  const rows: string[] = [];
  const from = formatAddress(parsed.from);
  const to = formatAddress(parsed.to);
  const cc = formatAddress(parsed.cc);
  const bcc = formatAddress(parsed.bcc);
  const date = parsed.date
    ? parsed.date.toLocaleString('en-US', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
      })
    : '';

  if (from) rows.push(metaRow('From', from));
  if (to) rows.push(metaRow('To', to));
  if (cc) rows.push(metaRow('Cc', cc));
  if (bcc) rows.push(metaRow('Bcc', bcc));
  if (date) rows.push(metaRow('Date', date));

  const subject = escapeHtml(parsed.subject || '(no subject)');
  return `<div class="eml-header">
  <h1 class="eml-subject">${subject}</h1>
  <div class="eml-meta">${rows.join('')}</div>
</div>`;
}

function metaRow(label: string, value: string): string {
  return `<div><span class="label">${label}:</span> <span class="value">${escapeHtml(value)}</span></div>`;
}

function formatAddress(
  addr: AddressObject | AddressObject[] | undefined,
): string {
  if (!addr) return '';
  if (Array.isArray(addr)) return addr.map((a) => a.text).filter(Boolean).join(', ');
  return addr.text || '';
}

function renderBody(
  parsed: ParsedMail,
  attachments: Attachment[],
  consumedCids: Set<string>,
): string {
  if (parsed.html) {
    return inlineCidImages(parsed.html, attachments, consumedCids);
  }

  const text = parsed.text || '';
  return `<pre>${escapeHtml(text)}</pre>`;
}

function inlineCidImages(
  html: string,
  attachments: Attachment[],
  consumedCids: Set<string>,
): string {
  let out = html;
  for (const att of attachments) {
    if (!att.cid) continue;
    const cidEscaped = att.cid.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const pattern = new RegExp(`cid:${cidEscaped}`, 'gi');
    if (!pattern.test(out)) continue;
    const dataUri = `data:${att.contentType};base64,${att.content.toString('base64')}`;
    out = out.replace(new RegExp(`cid:${cidEscaped}`, 'gi'), dataUri);
    consumedCids.add(att.cid);
  }
  return out;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
