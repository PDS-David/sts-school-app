const ALLOWED_TAGS = new Set([
  'html','head','body','title','style','main','section','article','header','footer',
  'div','span','p','br','hr','h1','h2','h3','h4','h5','h6',
  'strong','b','em','i','u','s','small','sub','sup','blockquote','pre','code',
  'ul','ol','li','table','caption','colgroup','col','thead','tbody','tfoot','tr','th','td',
  'a','img',
]);
const VOID_TAGS = new Set(['br','hr','img','col']);
const DROP_CONTENT_TAGS = new Set([
  'script','iframe','frame','frameset','object','embed','applet','svg','math',
  'form','input','button','textarea','select','option','video','audio','source',
  'canvas','template','noscript','noembed','noframes',
]);
const GLOBAL_ATTRS = new Set(['class','id','title','style','lang','dir','align','width','height','role']);
const TAG_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href','target','rel']),
  img: new Set(['src','alt','width','height']),
  table: new Set(['border','cellpadding','cellspacing','width','align']),
  th: new Set(['colspan','rowspan','scope','width','align','valign']),
  td: new Set(['colspan','rowspan','width','align','valign']),
  col: new Set(['span','width']),
  ol: new Set(['start','type']),
  li: new Set(['value']),
};
const CSS_PROPERTIES = new Set([
  'color','background-color','background','font-family','font-size','font-weight','font-style',
  'text-align','vertical-align','white-space','text-decoration','text-transform','line-height',
  'letter-spacing','word-spacing','border','border-collapse','border-spacing','border-color',
  'border-style','border-width','border-top','border-right','border-bottom','border-left',
  'border-top-color','border-right-color','border-bottom-color','border-left-color',
  'border-top-width','border-right-width','border-bottom-width','border-left-width',
  'padding','padding-top','padding-right','padding-bottom','padding-left',
  'margin','margin-top','margin-right','margin-bottom','margin-left',
  'width','min-width','max-width','height','min-height','max-height',
  'display','page-break-before','page-break-after','page-break-inside',
  'break-before','break-after','break-inside','table-layout','border-radius',
]);
const SAFE_CSS_VALUE = /^[#(),.%\w\s"'/-]+$/;
const SAFE_RASTER_DATA = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i;

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function safeDimension(value: string): string | null {
  const normalized = value.trim();
  return /^(?:\d{1,4}|\d{1,4}(?:\.\d{1,2})?(?:px|%|pt|mm|cm|in))$/i.test(normalized) ? normalized : null;
}

function sanitizeCssDeclarations(css: string): string {
  const output: string[] = [];
  for (const declaration of css.replace(/\/\*[\s\S]*?\*\//g, '').split(';')) {
    const separator = declaration.indexOf(':');
    if (separator < 1) continue;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration.slice(separator + 1).trim();
    if (!CSS_PROPERTIES.has(property) || !value || value.length > 240) continue;
    if (!SAFE_CSS_VALUE.test(value) || /(?:url|expression|javascript|vbscript|@import|var\s*\(|attr\s*\(|calc\s*\(|behavior|-moz-binding)/i.test(value)) continue;
    if (/[<>{}\\]/.test(value)) continue;
    if (property === 'display' && !/^(?:block|inline|inline-block|table|table-row|table-cell|table-row-group|table-header-group|table-footer-group|none)$/i.test(value)) continue;
    output.push(property + ':' + value);
  }
  return output.join(';');
}

function sanitizeStyleSheet(css: string): string {
  const output: string[] = [];
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g);
  for (const match of rules) {
    const selector = match[1].trim();
    const declarations = sanitizeCssDeclarations(match[2]);
    const safeSelector = selector === '@page' ||
      selector.split(',').every(part => /^(?:[a-z][a-z0-9-]*|[.#][a-z][a-z0-9_-]*)(?:\s+(?:[a-z][a-z0-9-]*|[.#][a-z][a-z0-9_-]*))*$/i.test(part.trim()));
    if (safeSelector && declarations) output.push(selector + '{' + declarations + '}');
  }
  return output.join('\n');
}

function safeLink(value: string): string | null {
  const candidate = value.trim();
  if (!candidate || /[\u0000-\u0020]/.test(candidate)) return null;
  if (/^#[a-z0-9_.:-]+$/i.test(candidate)) return candidate;
  if (/^\/(?!\/)[a-z0-9_./?&=%#-]+$/i.test(candidate)) return candidate;
  try {
    const url = new URL(candidate);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.toString() : null;
  } catch { return null; }
}

function safeImageSource(value: string): string | null {
  const candidate = value.trim();
  if (candidate.length > 700_000) return null;
  if (SAFE_RASTER_DATA.test(candidate)) return candidate;
  if (/^\/(?:assets|uploads\/report-assets)\/[a-z0-9_./-]+(?:\?[a-z0-9_=&%-]*)?$/i.test(candidate)) return candidate;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' || !/(?:^|\.)sowtheseedschools\.ng$/i.test(url.hostname)) return null;
    return url.toString();
  } catch { return null; }
}

function readTagEnd(source: string, start: number): number {
  let quote = '';
  for (let index = start + 1; index < source.length; index++) {
    const char = source[index];
    if (quote) { if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === '>') return index;
  }
  return -1;
}

function parseAttributes(source: string): Array<[string, string]> {
  const attributes: Array<[string, string]> = [];
  let index = 0;
  while (index < source.length) {
    while (/\s/.test(source[index] ?? '')) index++;
    if (index >= source.length || source[index] === '/') break;
    const nameStart = index;
    while (index < source.length && /[a-z0-9:_-]/i.test(source[index])) index++;
    if (index === nameStart) { index++; continue; }
    const name = source.slice(nameStart, index).toLowerCase();
    while (/\s/.test(source[index] ?? '')) index++;
    let value = '';
    if (source[index] === '=') {
      index++;
      while (/\s/.test(source[index] ?? '')) index++;
      const quote = source[index] === '"' || source[index] === "'" ? source[index++] : '';
      const valueStart = index;
      if (quote) {
        while (index < source.length && source[index] !== quote) index++;
        value = source.slice(valueStart, index);
        if (source[index] === quote) index++;
      } else {
        while (index < source.length && !/[\s>]/.test(source[index])) index++;
        value = source.slice(valueStart, index);
      }
    }
    attributes.push([name, value]);
  }
  return attributes;
}

function sanitizeTag(name: string, rawAttributes: string): string {
  const allowed = new Set([...GLOBAL_ATTRS, ...(TAG_ATTRS[name] ?? [])]);
  const output: string[] = [];
  let targetBlank = false;
  for (const [attribute, rawValue] of parseAttributes(rawAttributes)) {
    if (!allowed.has(attribute) || attribute.startsWith('on') || attribute === 'srcdoc') continue;
    let value = rawValue;
    if (attribute === 'style') {
      value = sanitizeCssDeclarations(value);
      if (!value) continue;
    } else if (attribute === 'href') {
      const safe = safeLink(value); if (!safe) continue; value = safe;
    } else if (attribute === 'src' && name === 'img') {
      const safe = safeImageSource(value); if (!safe) continue; value = safe;
    } else if (['width','height'].includes(attribute)) {
      const safe = safeDimension(value); if (!safe) continue; value = safe;
    } else if (['colspan','rowspan','span','start','value','border','cellpadding','cellspacing'].includes(attribute)) {
      if (!/^\d{1,4}$/.test(value.trim())) continue;
      value = value.trim();
    } else if (attribute === 'target') {
      if (value !== '_blank') continue;
      targetBlank = true;
    } else if (attribute === 'rel') {
      value = 'noopener noreferrer';
    } else if (attribute === 'class') {
      value = value.split(/\s+/).filter(token => /^[a-z0-9_-]{1,64}$/i.test(token)).join(' ');
      if (!value) continue;
    } else if (attribute === 'id') {
      if (!/^[a-z][a-z0-9_-]{0,63}$/i.test(value)) continue;
    } else if (attribute === 'dir') {
      if (!['ltr','rtl','auto'].includes(value)) continue;
    } else if (attribute === 'align') {
      if (!['left','right','center','justify','char'].includes(value.toLowerCase())) continue;
    } else if (attribute === 'valign') {
      if (!['top','middle','bottom','baseline'].includes(value.toLowerCase())) continue;
    } else if (attribute === 'scope') {
      if (!['row','col','rowgroup','colgroup'].includes(value.toLowerCase())) continue;
    } else if (attribute === 'role') {
      if (!['presentation','img','table','row','cell'].includes(value.toLowerCase())) continue;
    }
    output.push(attribute + '="' + escapeAttribute(value) + '"');
  }
  if (targetBlank && name === 'a' && !output.some(item => item.startsWith('rel='))) output.push('rel="noopener noreferrer"');
  if (name === 'img' && !output.some(item => item.startsWith('src='))) return '';
  return '<' + name + (output.length ? ' ' + output.join(' ') : '') + '>';
}

/** Securely preserve report layout while removing executable HTML and CSS. */
export function sanitizeConsolidatedReportHtml(input: string): string {
  if (typeof input !== 'string' || !input) return '';
  const output: string[] = [];
  const stack: string[] = [];
  let cursor = 0;
  while (cursor < input.length) {
    if (input[cursor] !== '<') {
      const next = input.indexOf('<', cursor);
      const end = next < 0 ? input.length : next;
      output.push(input.slice(cursor, end));
      cursor = end;
      continue;
    }
    if (input.startsWith('<!--', cursor)) {
      const end = input.indexOf('-->', cursor + 4);
      cursor = end < 0 ? input.length : end + 3;
      continue;
    }
    const end = readTagEnd(input, cursor);
    if (end < 0) { output.push('&lt;'); cursor++; continue; }
    const raw = input.slice(cursor + 1, end);
    const closing = /^\s*\//.test(raw);
    const match = /^\s*\/?\s*([a-z][a-z0-9-]*)/i.exec(raw);
    cursor = end + 1;
    if (!match || /^\s*!|^\s*\?/.test(raw)) continue;
    const name = match[1].toLowerCase();
    if (closing) {
      if (name === 'style') continue;
      if (!ALLOWED_TAGS.has(name) || VOID_TAGS.has(name)) continue;
      const position = stack.lastIndexOf(name);
      if (position < 0) continue;
      while (stack.length > position) output.push('</' + stack.pop() + '>');
      continue;
    }
    if (DROP_CONTENT_TAGS.has(name)) {
      if (!/\/\s*$/.test(raw)) {
        const close = new RegExp('</\\s*' + name + '\\s*>', 'ig');
        close.lastIndex = cursor;
        const found = close.exec(input);
        cursor = found ? close.lastIndex : input.length;
      }
      continue;
    }
    if (name === 'style') {
      const close = /<\/\s*style\s*>/ig;
      close.lastIndex = cursor;
      const found = close.exec(input);
      if (!found) { cursor = input.length; continue; }
      const safeCss = sanitizeStyleSheet(input.slice(cursor, found.index));
      if (safeCss) output.push('<style>' + safeCss + '</style>');
      cursor = close.lastIndex;
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) continue;
    const attributes = raw.slice(match[0].length).replace(/\/\s*$/, '');
    const tag = sanitizeTag(name, attributes);
    if (!tag) continue;
    const selfClosing = /\/\s*$/.test(raw) || VOID_TAGS.has(name);
    output.push(selfClosing && !VOID_TAGS.has(name) ? tag.slice(0, -1) + ' />' : tag);
    if (!selfClosing) stack.push(name);
  }
  while (stack.length) output.push('</' + stack.pop() + '>');
  return output.join('');
}
