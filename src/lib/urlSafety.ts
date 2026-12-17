/**
 * Shared client-side URL & HTML sanitization helpers to block javascript:/data: links and unsafe markup.
 */

export function sanitizeSafeHttpUrl(rawUrl?: string | null): string | undefined {
  const raw = String(rawUrl || '').trim();
  if (!raw) return undefined;

  // Reject dangerous schemes immediately (including obfuscated whitespace/control chars)
  const compact = raw.replace(/[\u0000-\u001F\u007F\s]+/g, '').toLowerCase();
  if (
    compact.startsWith('javascript:') ||
    compact.startsWith('data:') ||
    compact.startsWith('vbscript:') ||
    compact.startsWith('file:') ||
    compact.startsWith('blob:')
  ) {
    return undefined;
  }

  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Strips scripts, active elements, inline event handlers, and dangerous URLs before rendering email HTML inside a sandboxed iframe.
 */
export function sanitizeEmailHtml(rawHtml?: string | null): string {
  const input = String(rawHtml || '');
  if (!input) return '';

  let sanitized = input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/<applet[\s\S]*?>[\s\S]*?<\/applet>/gi, '')
    .replace(/<base[\s\S]*?>/gi, '')
    .replace(/<meta[\s\S]*?http-equiv=["']?refresh["']?[\s\S]*?>/gi, '')
    .replace(/<form[\s\S]*?>[\s\S]*?<\/form>/gi, '')
    // Strip inline event handlers (onclick, onerror, onload, etc.)
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Block javascript: / vbscript: / data:text/html in href/src/action attributes
    .replace(
      /(href|src|action|formaction|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi,
      '$1="#"'
    );

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 12px; font-size: 13px; line-height: 1.55; word-break: break-word; }
  img { max-width: 100%; height: auto; }
  a { color: #4f46e5; }
  table { max-width: 100% !important; }
</style>
</head>
<body>${sanitized}</body>
</html>`;
}
