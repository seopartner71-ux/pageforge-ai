import { Document, Packer, Paragraph, TextRun, HeadingLevel, Header, Footer, PageNumber, Table, TableRow, WidthType } from 'docx';
import { dataCell, PAGE_W, scaleWidths, C } from '@/lib/pagespeed/docxPrimitives';
import { FACT_STATUS_LABELS, SOURCE_FRESHNESS_LABELS, SOURCE_TYPE_LABELS, type FullKnowledgeProfile } from './types';
import type { KnowledgeClientReport } from './clientReport';

const text = (value: string, bold = false) => new Paragraph({
  spacing: { after: 120, line: 280 },
  children: [new TextRun({ text: value || 'Не указано', bold, font: 'Arial', size: 21 })],
});
const lines = (value: string) => value.split(/\r?\n/).filter(Boolean).map(v => text(v));
const heading = (value: string) => new Paragraph({ text: value, heading: HeadingLevel.HEADING_1, keepNext: true });
const table = (headers: string[], rows: string[][], ratios: number[]) => {
  const widths = scaleWidths(ratios);
  return new Table({
    width: { size: PAGE_W, type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: headers.map((h, i) => dataCell(h, { width: widths[i], bold: true, bg: C.headerBg })) }),
      ...rows.map(row => new TableRow({ children: row.map((v, i) => dataCell(v, { width: widths[i] })) }))],
  });
};

export async function createKnowledgeClientDocx(full: FullKnowledgeProfile, report: KnowledgeClientReport): Promise<Blob> {
  const p = full.profile;
  const children: Array<Paragraph | Table> = [
    new Paragraph({ text: 'Информационный профиль компании для ИИ-поиска', heading: HeadingLevel.TITLE }),
    text(p.identity.brand_name || p.identity.official_name || p.name, true),
    text(`Сайт: ${p.site_url} · Версия профиля: ${p.current_version}`),
    text(`Дата отчёта: ${new Date(report.generatedAt).toLocaleDateString('ru-RU')}`),
    text(`Последний анализ сайта: ${p.last_analyzed_at ? new Date(p.last_analyzed_at).toLocaleString('ru-RU') : 'не зафиксирован'}`),
    heading('1. Резюме и выводы'), ...report.conclusions.map(v => text(v)),
    heading('2. Сохранённые сведения о компании'),
    text('Сведения ниже взяты из профиля; наличие записи само по себе не является независимой проверкой её достоверности.'),
    table(['Поле', 'Значение'], [
      ['Официальное название', p.identity.official_name], ['Бренд', p.identity.brand_name],
      ['Юридическое лицо', p.company_brand.legal_entity.name], ['Производитель', p.company_brand.manufacturer.name],
      ['Владелец бренда', p.company_brand.brand_owner.name], ['Дистрибьютор', p.company_brand.distributor.name],
      ['Отрасль', p.identity.industry], ['Специализация', p.business.specialization],
      ['География', [p.geography.country, ...p.geography.cities, ...p.geography.presence_regions].filter(Boolean).join(', ')],
    ], [1, 2]), ...lines(p.business.detailed_description),
    heading('3. Результаты контроля качества'),
    text('Проверяются сохранённые данные, синтаксис ссылок и согласованность файлов; HTTP-доступность, позиции и ответы ИИ здесь не измеряются.'),
    table(['Проверка', 'Статус', 'Основание'], report.quality.checks.map(c => [c.title, c.status === 'ok' ? 'Пройдено' : c.status === 'error' ? 'Критическое замечание' : 'Предупреждение', c.detail]), [2, 1, 3]),
    heading('4. Техническое задание и порядок внедрения'),
    text('Приоритеты экспертно-эвристические: P1 — критические замечания заполненности или противоречия, P2 — согласование и улучшения, P3 — публикация после согласования; это не прогноз SEO-эффекта.'),
  ];
  report.tasks.forEach((task, i) => {
    children.push(new Paragraph({ text: `${i + 1}. ${task.priority} · ${task.title}`, heading: HeadingLevel.HEADING_2, keepNext: true }),
      text(`Ответственный: ${task.owner}`, true), ...lines(`Основание: ${task.evidence}`),
      ...lines(`Что сделать: ${task.action}`), ...lines(`Критерии приёмки: ${task.acceptance}`));
    task.urls.forEach(url => children.push(text(`Адрес из профиля / предложения: ${url}`)));
  });
  children.push(heading('5. ИИ-предложения, ожидающие согласования'),
    text('Ниже — предложения анализа, а не установленные факты. Они не включаются автоматически в сведения о компании.'));
  if (!report.pending.length) children.push(text('Нерассмотренных предложений нет.'));
  report.pending.forEach(proposal => children.push(text(proposal.field_label, true), ...lines(proposal.proposed_value),
    text(`Источник: ${proposal.source_url || 'не указан'} · Тип: ${proposal.kind === 'fact' ? 'кандидат в факт' : proposal.kind === 'company_claim' ? 'заявление компании' : 'требует проверки'}`),
    ...(proposal.conflict_note ? lines(`Противоречие: ${proposal.conflict_note}`) : [])));
  children.push(heading('6. Реестр утверждений и источников'));
  if (!full.facts.length) children.push(text('Реестр утверждений пуст.'));
  full.facts.forEach(f => children.push(...lines(f.statement), text(`Статус: ${FACT_STATUS_LABELS[f.verification_status]}`),
    text(`Источник: ${f.source_url || 'не указан'} · Дата подтверждения: ${f.confirmed_at || 'не указана'}`), ...lines(f.comment)));
  full.sources.forEach(s => children.push(text(s.title || s.url, true), text(s.url),
    text(`${SOURCE_TYPE_LABELS[s.source_type]} · ${SOURCE_FRESHNESS_LABELS[s.freshness_status]}`)));
  children.push(heading('7. Каталог и FAQ'));
  [...full.products.map(item => ({ item, kind: 'Товар / категория' })), ...full.services.map(item => ({ item, kind: 'Услуга / категория' }))].forEach(({ item, kind }) =>
    children.push(text(`${kind}: ${item.name}`, true), ...lines(item.description), text(`Страница: ${item.page_url || 'не указана'}`)));
  full.faqs.forEach(faq => children.push(text(faq.question, true), ...lines(faq.answer), text(`Источники: ${faq.source_urls.join(', ') || 'не указаны'} · ${faq.is_ai_generated ? 'Создано ИИ, требуется редакционная проверка' : 'Сохранено в профиле'}`)));
  children.push(heading('8. Передача материалов и контроль результата'),
    text('Приложение к отчёту: ZIP из вкладки «Генерация документов» с llm-info.html, llms.txt, llms-full.txt и ai-info.json. Word-отчёт не заменяет этот пакет.'),
    text('Порядок: согласование предложений и фактов → выполнение ТЗ → повторная фиксация четырёх файлов → размещение → ручная проверка адресов и содержимого.'),
    text('Зафиксируйте исходные ответы ИИ по одинаковому набору запросов и реальные переходы; после размещения повторяйте измерения по той же методике. Только такие измерения позволяют оценить эффект; этот отчёт не подтверждает индексацию или цитирование.'),
    text('Выводы и ТЗ сформированы по правилам контроля качества сохранённого профиля; новый ИИ-анализ при экспорте не выполняется. Источники и статусы требуют проверки специалистом.'));
  const doc = new Document({
    title: `Информационный профиль — ${p.name}`, description: 'Клиентский отчёт с источниками и техническим заданием',
    styles: { default: { document: { run: { font: 'Arial', size: 21, color: C.text } } }, paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Arial', size: 28, bold: true, color: C.navy }, paragraph: { outlineLevel: 0, spacing: { before: 280, after: 160 } } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Arial', size: 24, bold: true, color: C.navy }, paragraph: { outlineLevel: 1, spacing: { before: 200, after: 120 } } },
    ] },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 900, right: 900, bottom: 900, left: 900 } } },
      headers: { default: new Header({ children: [text('Информационный профиль компании')] }) },
      footers: { default: new Footer({ children: [new Paragraph({ children: [new TextRun('Клиентский отчёт · Страница '), new TextRun({ children: [PageNumber.CURRENT] })] })] }) }, children }],
  });
  return Packer.toBlob(doc);
}