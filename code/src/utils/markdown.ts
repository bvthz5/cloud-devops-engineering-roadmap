import { Marked, type Renderer, type Tokens } from 'marked';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import shell from 'highlight.js/lib/languages/shell';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import yaml from 'highlight.js/lib/languages/yaml';
import json from 'highlight.js/lib/languages/json';
import ini from 'highlight.js/lib/languages/ini';
import python from 'highlight.js/lib/languages/python';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import sql from 'highlight.js/lib/languages/sql';
import nginx from 'highlight.js/lib/languages/nginx';
import diff from 'highlight.js/lib/languages/diff';
import go from 'highlight.js/lib/languages/go';
import css from 'highlight.js/lib/languages/css';
import markdownLang from 'highlight.js/lib/languages/markdown';
import plaintext from 'highlight.js/lib/languages/plaintext';

hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('zsh', bash);
hljs.registerLanguage('shell', shell);
hljs.registerLanguage('dockerfile', dockerfile);
hljs.registerLanguage('docker', dockerfile);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('yml', yaml);
hljs.registerLanguage('json', json);
hljs.registerLanguage('ini', ini);
hljs.registerLanguage('toml', ini);
hljs.registerLanguage('hcl', ini);
hljs.registerLanguage('terraform', ini);
hljs.registerLanguage('tf', ini);
hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('java', java);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('jsx', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('tsx', typescript);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('nginx', nginx);
hljs.registerLanguage('diff', diff);
hljs.registerLanguage('go', go);
hljs.registerLanguage('golang', go);
hljs.registerLanguage('css', css);
hljs.registerLanguage('markdown', markdownLang);
hljs.registerLanguage('md', markdownLang);
hljs.registerLanguage('text', plaintext);
hljs.registerLanguage('plaintext', plaintext);

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

const markedInstance = new Marked({
  gfm: true,
  breaks: false,
});

markedInstance.use({
  renderer: {
    code({ text, lang }: Tokens.Code): string {
      const cleanLang = (lang || 'text').trim().toLowerCase();
      const validLang = cleanLang && hljs.getLanguage(cleanLang) ? cleanLang : '';
      let highlighted = '';
      try {
        highlighted = validLang
          ? hljs.highlight(text, { language: validLang }).value
          : escapeHtml(text);
      } catch {
        highlighted = escapeHtml(text);
      }
      const encoded = encodeURIComponent(text);
      return `
    <div class="code-block-wrapper notranslate" translate="no">
      <div class="code-block-header">
        <span>${escapeHtml(cleanLang || 'code')}</span>
        <button type="button" class="code-copy-btn" data-copy-code="${encoded}">Copy</button>
      </div>
      <pre><code class="hljs ${validLang ? `language-${escapeHtml(validLang)}` : ''}">${highlighted}</code></pre>
    </div>
  `;
    },
    codespan({ text }: Tokens.Codespan): string {
      return `<code class="notranslate" translate="no">${escapeHtml(text)}</code>`;
    },
    table(this: Renderer, token: Tokens.Table): string {
      let header = '';
      let body = '';
      let cell = '';
      for (let j = 0; j < token.header.length; j++) {
        cell += this.tablecell(token.header[j]);
      }
      header += this.tablerow({ text: cell });
      for (let j = 0; j < token.rows.length; j++) {
        const row = token.rows[j];
        cell = '';
        for (let k = 0; k < row.length; k++) {
          cell += this.tablecell(row[k]);
        }
        body += this.tablerow({ text: cell });
      }
      return `<div class="table-scroll-wrapper"><table><thead>${header}</thead>${body ? `<tbody>${body}</tbody>` : ''}</table></div>`;
    },
    heading(this: Renderer, { tokens, depth }: Tokens.Heading): string {
      const html = this.parser.parseInline(tokens);
      const id = slugifyHeading(html);
      const idAttr = id ? ` id="${escapeHtml(id)}"` : '';
      return `<h${depth}${idAttr}>${html}</h${depth}>\n`;
    },
    link(this: Renderer, { href, title, tokens }: Tokens.Link): string {
      const body = this.parser.parseInline(tokens);
      const safeHref = href && /^(https?:\/\/|#|\/|\.)/i.test(href) ? href : '#';
      const isExternal = /^https?:\/\//i.test(safeHref);
      const isStaticAsset = /^\.?\/assets\//i.test(safeHref);
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      const targetAttr = isExternal || isStaticAsset ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${escapeHtml(safeHref)}"${titleAttr}${targetAttr}>${body}</a>`;
    },
  },
});

export function renderMarkdown(markdown: string): string {
  if (!markdown) return '';
  const sanitized = markdown.replace(/\r/g, '');
  try {
    return markedInstance.parse(sanitized) as string;
  } catch {
    return `<pre>${escapeHtml(sanitized)}</pre>`;
  }
}

export function renderInlineMarkdown(markdown: string): string {
  if (!markdown) return '';
  const sanitized = markdown.replace(/\r/g, '');
  try {
    return markedInstance.parseInline(sanitized) as string;
  } catch {
    return escapeHtml(sanitized);
  }
}
