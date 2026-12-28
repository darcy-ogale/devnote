import { Marked } from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';

const escape = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const marked = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    code({ text, lang }) {
      const language = (lang || '').split(/\s/)[0];
      const html = language && hljs.getLanguage(language) ? hljs.highlight(text, { language }).value : escape(text);
      return `<pre><code class="hljs">${html}</code></pre>`;
    },
  },
});

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noreferrer'); }
  if (node.tagName === 'INPUT') node.removeAttribute('disabled');
});

export const renderMarkdown = (source) =>
  DOMPurify.sanitize(marked.parse(source || ''), { FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select'], FORBID_ATTR: ['style'] });

/** Flips the n-th checklist box in the source, ignoring anything inside code fences. */
export function toggleCheck(source, n) {
  let fence = null;
  let seen = -1;
  return source.split('\n').map((line) => {
    const mark = line.match(/^\s*(```|~~~)/);
    if (mark) fence = fence ? (mark[1] === fence ? null : fence) : mark[1];
    if (fence || mark) return line;
    return line.replace(/^(\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\](?=\s))/, (all, a, state, b) =>
      (++seen === n ? a + (state === ' ' ? 'x' : ' ') + b : all));
  }).join('\n');
}
