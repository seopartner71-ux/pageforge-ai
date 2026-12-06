import { Document, Packer, Paragraph, TextRun, HeadingLevel, Header, Footer, PageNumber } from 'docx';
import { saveAs } from 'file-saver';
import { PLATFORMS, summarizeChecks } from '../../../supabase/functions/_shared/browser-visibility';
import type { BrowserCheck } from './types';
export async function exportBrowserReport(brand: string, domain: string, checks: BrowserCheck[], lang: string) {
  const en = lang === 'en';
  const tx = (ru: string, eng: string) => en ? eng : ru;
  const summary = summarizeChecks(checks);
  const p = (text: string) => new Paragraph({ children: [new TextRun({ text, size: 22 })], spacing: { after: 120 } });
  const h = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 120 } });
  const children = [new Paragraph({ text: tx('Проверка бренда в веб-сервисах ИИ', 'Brand observation in AI web services'), heading: HeadingLevel.TITLE }), p(`${brand} — ${domain}`), p(new Date().toLocaleString(en ? 'en-GB' : 'ru-RU')), h(tx('Резюме наблюдений', 'Observation summary')), p(tx(`Получено полных ответов: ${summary.captured} из ${summary.total}. Упоминаний бренда: ${summary.mentions}; ссылок на сайт: ${summary.linked}.`, `Complete responses: ${summary.captured} of ${summary.total}. Brand mentions: ${summary.mentions}; website links: ${summary.linked}.`)), p(tx('Это выборка наблюдаемых ответов, а не оценка доли всего рынка. Ошибки и недоступные сервисы исключены из расчёта. Веб-ответы не смешиваются с ответами моделей через API. Источники извлечены браузерным агентом и требуют проверки перед отправкой клиенту.', 'This is a sample of observed responses, not a market-wide visibility estimate. Errors and unavailable services are excluded. Web responses are separate from model API answers. Sources are extracted by a browser agent and require review before client delivery.'))];
  for (const c of checks) {
    const label = c.platform in PLATFORMS ? PLATFORMS[c.platform as keyof typeof PLATFORMS].label : c.platform;
    children.push(h(`${label} — ${c.query_text}`), p(`${tx('Статус', 'Status')}: ${c.status} · ${c.checked_at || '—'}`));
    if (c.status !== 'captured') { children.push(p(c.error_message || tx('Проверка не подтверждена', 'Observation not confirmed'))); continue; }
    children.push(p(`${tx('Бренд', 'Brand')}: ${c.brand_mentioned ? tx('упомянут', 'mentioned') : tx('не упомянут', 'not mentioned')} · ${tx('Ссылка на сайт', 'Website link')}: ${c.domain_linked ? tx('есть', 'present') : tx('нет', 'absent')}`), p(c.answer_url || '—'), p(c.answer_text || '—'));
    const sources = Array.isArray(c.sources) ? c.sources : [];
    for (const s of sources) if (s && typeof s === 'object' && !Array.isArray(s) && typeof s.url === 'string') children.push(p(`${typeof s.title === 'string' ? s.title : ''} — ${s.url}`));
    const files = Array.isArray(c.evidence_files) ? c.evidence_files : [];
    if (files.length) children.push(p(tx('Скриншот доступен в карточке проверки сервиса.', 'A screenshot is available in the observation details.')));
  }
  const doc = new Document({ sections: [{ headers: { default: new Header({ children: [p('Системное SEO')] }) }, footers: { default: new Footer({ children: [new Paragraph({ children: [new TextRun('Системное SEO · '), new TextRun({ children: [PageNumber.CURRENT] })] })] }) }, children }] });
  saveAs(await Packer.toBlob(doc), `Системное-SEO_ИИ-ответы_${domain.replace(/[^\w.-]/g, '_')}.docx`);
}
