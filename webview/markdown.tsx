import { marked } from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/core';
import typescript from 'highlight.js/lib/languages/typescript';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import python from 'highlight.js/lib/languages/python';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import { useMemo } from 'react';
import { post } from './bridge';
import { t } from '../shared/i18n';
hljs.registerLanguage('typescript', typescript); hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('json', json); hljs.registerLanguage('bash', bash); hljs.registerLanguage('python', python);
hljs.registerLanguage('css', css); hljs.registerLanguage('html', xml); hljs.registerLanguage('xml', xml);

function escaped(value: string) { return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)); }
const renderer = new marked.Renderer();
renderer.code = ({ text, lang }) => {
  const language = (lang ?? '').split(/\s/)[0];
  const code = language && hljs.getLanguage(language) ? hljs.highlight(text, { language, ignoreIllegals: true }).value : escaped(text);
  return `<div class="code-block"><div class="code-header"><span>${escaped(language || 'code')}</span><button class="copy-code" type="button" aria-label="${t('复制代码')}">${t('复制')}</button></div><pre><code>${code}</code></pre></div>`;
};
// Network images are intentionally omitted; the extension webview has no network access.
renderer.image = ({ text }) => `<span class="image-placeholder">${t('[图片：{alt}]', { alt: escaped(text) })}</span>`;
marked.setOptions({ renderer, gfm: true, breaks: false });

export function Markdown({ text }: { text: string }) {
  const html = useMemo(() => DOMPurify.sanitize(marked.parse(text, { async: false }), { FORBID_TAGS: ['style', 'script', 'iframe', 'form', 'input', 'img'], FORBID_ATTR: ['style'], ADD_ATTR: ['aria-label'] }), [text]);
  return <div className="markdown" dangerouslySetInnerHTML={{ __html: html }} onClick={event => {
    const target = event.target as HTMLElement;
    if (target.closest('.copy-code')) {
      const button = target.closest('.copy-code')!; const code = button.closest('.code-block')?.querySelector('code')?.textContent ?? '';
      post({ type: 'copy', text: code }); button.textContent = t('已复制'); setTimeout(() => { button.textContent = t('复制'); }, 1400); return;
    }
    const link = target.closest('a'); if (!link) return;
    event.preventDefault(); const href = link.getAttribute('href') ?? '';
    if (/^https?:\/\//i.test(href)) post({ type: 'openLink', value: href });
    else if (href && !/^[a-z][a-z\d+.-]*:/i.test(href)) post({ type: 'openFile', path: decodeURIComponent(href).replace(/#L(\d+).*$/, ':$1') });
  }} />;
}
