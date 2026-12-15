/* Dependency-free markdown renderer tuned for chat output. */

import { esc, icon } from './util.js';

const KEYWORDS = {
  js: 'await async break case catch class const continue debugger default delete do else export extends false finally for from function get if implements import in instanceof interface let new null of return set static super switch this throw true try typeof undefined var void while yield',
  py: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield',
  sh: 'if then else elif fi for while do done case esac function return export local readonly echo cd sudo npm npx pnpm yarn git curl wget docker python pip node true false',
  sql: 'select from where group by order having limit offset insert into values update set delete create table alter drop join left right inner outer on as and or not null is distinct union all case when then else end primary key foreign references',
  json: 'true false null',
  css: 'important media supports keyframes from to import root',
  html: '',
  yaml: 'true false null yes no on off',
  toml: 'true false',
};

const ALIASES = {
  javascript: 'js', jsx: 'js', mjs: 'js', cjs: 'js', ts: 'js', typescript: 'js', tsx: 'js', node: 'js',
  python: 'py', py3: 'py', bash: 'sh', shell: 'sh', zsh: 'sh', console: 'sh', terminal: 'sh',
  json5: 'json', jsonc: 'json', yml: 'yaml', htm: 'html', xml: 'html', svg: 'html', vue: 'html',
};

export const normalizeLang = (lang = '') => {
  const key = String(lang).trim().toLowerCase().split(/[\s:]/)[0];
  return ALIASES[key] || key;
};

const LANG_LABEL = { js: 'javascript', py: 'python', sh: 'shell', css: 'css', html: 'html', sql: 'sql' };

/* ---------------- syntax highlighting ---------------- */

export function highlight(code, lang) {
  const language = normalizeLang(lang);
  if (!KEYWORDS[language] && language !== 'html' && language !== 'css') return esc(code);
  const words = new Set((KEYWORDS[language] || '').split(/\s+/).filter(Boolean));
  const rules = [];

  if (['py', 'sh', 'yaml', 'toml'].includes(language)) rules.push(['com', /^#[^\n]*/]);
  if (['js', 'css', 'json'].includes(language)) rules.push(['com', /^\/\/[^\n]*/], ['com', /^\/\*[\s\S]*?\*\//]);
  if (language === 'sql') rules.push(['com', /^--[^\n]*/]);
  if (language === 'html') rules.push(['com', /^<!--[\s\S]*?-->/], ['kw', /^<\/?[a-zA-Z][\w:-]*/]);
  rules.push(
    ['str', /^("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)/],
    ['num', /^(?:0x[\da-fA-F]+|\d+(?:\.\d+)?)/],
    ['word', /^[A-Za-z_$@#][\w$-]*/],
    ['op', /^[+\-*/%=<>!&|^~?:]+/],
  );

  let out = '';
  let i = 0;
  while (i < code.length) {
    const rest = code.slice(i);
    const space = rest.match(/^\s+/);
    if (space) {
      out += space[0];
      i += space[0].length;
      continue;
    }
    let matched = false;
    for (const [kind, re] of rules) {
      const found = rest.match(re);
      if (!found) continue;
      const text = found[0];
      let cls = '';
      if (kind === 'word') {
        if (words.has(text)) cls = 'kw';
        else if (language === 'html' || language === 'css') cls = 'attr';
        else if (/^\s*\(/.test(code.slice(i + text.length))) cls = 'fn';
      } else {
        cls = kind;
      }
      out += cls ? `<span class="tok-${cls}">${esc(text)}</span>` : esc(text);
      i += text.length;
      matched = true;
      break;
    }
    if (!matched) {
      out += esc(code[i]);
      i += 1;
    }
  }
  return out;
}

/* ---------------- inline ---------------- */

export function renderInline(source) {
  const codes = [];
  let text = esc(source);

  text = text.replace(/`([^`\n]+)`/g, (_, code) => {
    codes.push(code);
    return `\u0001C${codes.length - 1}\u0001`;
  });

  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  text = text.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,!?:;])/g, '$1<em>$2</em>');
  text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  text = text.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g,
    '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  text = text.replace(/\u0001C(\d+)\u0001/g, (_, index) => `<code>${codes[Number(index)]}</code>`);

  return text;
}

/* ---------------- blocks ---------------- */

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.*)$/;
const HR_RE = /^\s{0,3}(-{3,}|\*{3,}|_{3,})\s*$/;
const QUOTE_RE = /^\s{0,3}>\s?(.*)$/;
const TABLE_SEP_RE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function codeBlockHtml(block) {
  const lang = normalizeLang(block.lang);
  const label = LANG_LABEL[lang] || lang || 'teks';
  return (
    '<div class="code-block">' +
      '<div class="cb-head">' +
        '<span class="cb-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
        `<span class="cb-lang">${esc(label)}</span>` +
        `<button class="cb-copy" type="button" data-copy-code="1">${icon('copy', 11)}<span>Salin</span></button>` +
      '</div>' +
      `<pre><code>${highlight(block.code, lang)}</code></pre>` +
    '</div>'
  );
}

function renderListItems(items) {
  const render = (start, indent) => {
    const ordered = items[start].ordered;
    let html = ordered ? '<ol>' : '<ul>';
    let i = start;
    while (i < items.length && items[i].indent >= indent) {
      const item = items[i];
      if (item.indent > indent) {
        const [sub, next] = render(i, item.indent);
        html = html.replace(/<\/li>$/, `${sub}</li>`);
        i = next;
        continue;
      }
      let text = item.text;
      text = text.replace(/^\[( |x|X)\]\s+/, (_, mark) => (mark === ' ' ? '☐ ' : '☑ '));
      let j = i + 1;
      let nested = '';
      while (j < items.length && items[j].indent > item.indent) {
        const [sub, next] = render(j, items[j].indent);
        nested += sub;
        j = next;
      }
      html += `<li>${renderInline(text)}${nested}</li>`;
      i = j;
    }
    html += ordered ? '</ol>' : '</ul>';
    return [html, i];
  };
  return render(0, items[0].indent)[0];
}

function renderTable(header, rows) {
  const head = `<thead><tr>${header.map((cell) => `<th>${renderInline(cell)}</th>`).join('')}</tr></thead>`;
  const body = rows.length
    ? `<tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${renderInline(cell)}</td>`).join('')}</tr>`).join('')}</tbody>`
    : '';
  return `<table>${head}${body}</table>`;
}

const splitRow = (line) =>
  line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());

function renderText(source) {
  const lines = source.split('\n');
  const out = [];
  let paragraph = [];
  let i = 0;

  const flush = () => {
    if (!paragraph.length) return;
    out.push(`<p>${renderInline(paragraph.join('\n')).replace(/\n/g, '<br>')}</p>`);
    paragraph = [];
  };

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      flush();
      i += 1;
      continue;
    }

    const heading = line.match(HEADING_RE);
    if (heading) {
      flush();
      const level = Math.min(heading[1].length, 6);
      out.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      i += 1;
      continue;
    }

    if (HR_RE.test(line)) {
      flush();
      out.push('<hr>');
      i += 1;
      continue;
    }

    if (line.includes('|') && lines[i + 1] && TABLE_SEP_RE.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      flush();
      const header = splitRow(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      out.push(renderTable(header, rows));
      continue;
    }

    if (QUOTE_RE.test(line)) {
      flush();
      const quote = [];
      while (i < lines.length && QUOTE_RE.test(lines[i])) {
        quote.push(lines[i].match(QUOTE_RE)[1]);
        i += 1;
      }
      out.push(`<blockquote>${renderInline(quote.join('\n')).replace(/\n/g, '<br>')}</blockquote>`);
      continue;
    }

    if (LIST_RE.test(line)) {
      flush();
      const items = [];
      while (i < lines.length) {
        const match = lines[i].match(LIST_RE);
        if (match) {
          items.push({
            indent: match[1].replace(/\t/g, '  ').length,
            ordered: /\d/.test(match[2]),
            text: match[3],
          });
          i += 1;
          continue;
        }
        if (!lines[i].trim()) {
          // a blank line between items of the same kind keeps one list together
          let lookahead = i;
          while (lookahead < lines.length && !lines[lookahead].trim()) lookahead += 1;
          const next = lines[lookahead]?.match(LIST_RE);
          if (next && items.length && /\d/.test(next[2]) === items[0].ordered) {
            i = lookahead;
            continue;
          }
          break;
        }
        if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) {
          items[items.length - 1].text += ` ${lines[i].trim()}`;
          i += 1;
          continue;
        }
        break;
      }
      out.push(renderListItems(items));
      continue;
    }

    paragraph.push(line);
    i += 1;
  }

  flush();
  return out.join('\n');
}

/**
 * Render markdown to HTML. Fenced code is extracted first so its contents are
 * never touched by inline formatting, and unterminated fences (mid-stream) are
 * still rendered as code blocks.
 */
export function renderMarkdown(source) {
  const blocks = [];
  const text = String(source ?? '').replace(/\r\n/g, '\n').replace(
    /```([\w+#.-]*)[^\n]*\n?([\s\S]*?)(?:```|$)/g,
    (_, lang, code) => {
      blocks.push({ lang, code: code.replace(/\n$/, '') });
      return `\u0000BLOCK${blocks.length - 1}\u0000`;
    },
  );

  const segments = text.split(/\u0000BLOCK(\d+)\u0000/);
  let html = '';
  for (let index = 0; index < segments.length; index += 1) {
    if (index % 2 === 1) html += codeBlockHtml(blocks[Number(segments[index])]);
    else html += renderText(segments[index]);
  }
  return html;
}

/** Plain-text preview used for titles, exports and speech. */
export function stripMarkdown(source = '') {
  return String(source)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~#>]+/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
