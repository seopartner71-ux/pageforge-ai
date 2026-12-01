import {
  AlignmentType,
  Document,
  Footer,
  Header,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import {
  C,
  calloutBox,
  dataCell,
  FONT,
  PAGE_W,
  pText,
  scaleWidths,
  sectionHeading,
  subHeading,
} from '@/lib/pagespeed/docxPrimitives';
import {
  BOT_CATEGORY_LABELS,
  VERIFICATION_META,
  type AiTrafficEventRow,
  type AiTrafficInsightPayload,
  type AiTrafficSite,
} from './types';

export interface BotSummaryRow {
  actorKey: string;
  name: string;
  vendor: string;
  category: string;
  hits: number;
  verified: number;
  probable: number;
  unverified: number;
  suspicious: number;
  err403: number;
  err404: number;
  err5xx: number;
}

export interface ReferralSummaryRow {
  actorKey: string;
  name: string;
  hits: number;
  probable: number;
  unverified: number;
}

export interface PageSummaryRow {
  urlPath: string;
  botHits: number;
  verifiedBotHits: number;
  suspiciousBotHits: number;
  referralHits: number;
  status2xx: number;
  status3xx: number;
  status403: number;
  status404: number;
  status5xx: number;
  lastSeenAt: string;
}

function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value);
  if (/[",;\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportEventsCsv(site: AiTrafficSite, events: AiTrafficEventRow[]) {
  const headers = [
    'Время (UTC)',
    'Тип',
    'Бот / Источник',
    'Вендор',
    'Категория',
    'Верификация',
    'Причина верификации',
    'URL',
    'HTTP',
    'Метод',
    'Канал',
    'Referer Host',
    'UTM Source',
    'IP (псевдоним)',
    'Тест',
  ];

  const rows = events.map((e) => [
    e.occurred_at,
    e.event_type === 'ai_bot' ? 'AI-бот' : 'AI-переход',
    e.event_type === 'ai_bot' ? e.bot_name ?? e.bot_code : e.referral_source,
    e.bot_vendor ?? '',
    e.bot_category ? BOT_CATEGORY_LABELS[e.bot_category] ?? e.bot_category : '',
    VERIFICATION_META[e.verification_status]?.short ?? e.verification_status,
    e.verification_reason ?? '',
    e.url_path,
    e.http_status ?? '',
    e.request_method ?? '',
    e.source_channel,
    e.referrer_host ?? '',
    e.utm_source ?? '',
    e.ip_pseudo ?? '',
    e.is_test ? 'Да' : 'Нет',
  ]);

  const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvEscape).join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const dateTag = new Date().toISOString().slice(0, 10);
  saveAs(blob, `sistemnoe-seo-events-${site.domain}-${dateTag}.csv`);
}

function headerRow(labels: string[], widths: number[]): TableRow {
  return new TableRow({
    tableHeader: true,
    children: labels.map((lbl, idx) =>
      dataCell(lbl, {
        width: widths[idx],
        bold: true,
        bg: C.headerBg,
        color: C.primary,
        size: 17,
      }),
    ),
  });
}

export async function exportAiTrafficDocx(params: {
  site: AiTrafficSite;
  periodDays: number;
  totals: {
    botHits: number;
    referralHits: number;
    verifiedHits: number;
    probableHits: number;
    unverifiedHits: number;
    suspiciousHits: number;
    err403: number;
    err404: number;
    err5xx: number;
  };
  bots: BotSummaryRow[];
  referrals: ReferralSummaryRow[];
  pages: PageSummaryRow[];
  insight: AiTrafficInsightPayload | null;
}) {
  const { site, periodDays, totals, bots, referrals, pages, insight } = params;
  const dateStr = new Date().toLocaleDateString('ru-RU');

  const kpiW = scaleWidths([3, 2, 3, 2]);
  const kpiTable = new Table({
    width: { size: PAGE_W, type: WidthType.DXA },
    columnWidths: kpiW,
    rows: [
      headerRow(['Показатель', 'Значение', 'Показатель', 'Значение'], kpiW),
      new TableRow({
        children: [
          dataCell('Обращения AI-ботов', { width: kpiW[0], bold: true }),
          dataCell(String(totals.botHits), { width: kpiW[1], align: AlignmentType.RIGHT }),
          dataCell('Подтверждённые (Verified IP)', { width: kpiW[2], bold: true }),
          dataCell(String(totals.verifiedHits), {
            width: kpiW[3],
            align: AlignmentType.RIGHT,
            color: C.goodText,
          }),
        ],
      }),
      new TableRow({
        children: [
          dataCell('Реальные AI-переходы людей', { width: kpiW[0], bold: true }),
          dataCell(String(totals.referralHits), { width: kpiW[1], align: AlignmentType.RIGHT }),
          dataCell('Подозрительные (IP ≠ CIDR)', { width: kpiW[2], bold: true }),
          dataCell(String(totals.suspiciousHits), {
            width: kpiW[3],
            align: AlignmentType.RIGHT,
            color: totals.suspiciousHits > 0 ? C.poorText : C.text,
          }),
        ],
      }),
      new TableRow({
        children: [
          dataCell('Вероятные (Probable UA/Referer)', { width: kpiW[0] }),
          dataCell(String(totals.probableHits), { width: kpiW[1], align: AlignmentType.RIGHT }),
          dataCell('HTTP 403 / 404 / 5xx', { width: kpiW[2] }),
          dataCell(`${totals.err403} / ${totals.err404} / ${totals.err5xx}`, {
            width: kpiW[3],
            align: AlignmentType.RIGHT,
            color: totals.err403 + totals.err5xx > 0 ? C.poorText : C.text,
          }),
        ],
      }),
    ],
  });

  const children: Array<Paragraph | Table> = [
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: 'СИСТЕМНОЕ SEO · ОТЧЁТ ПО AI-БОТАМ И ПЕРЕХОДАМ',
          bold: true,
          size: 18,
          color: C.accent,
          font: FONT,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: `${site.name} (${site.domain})`,
          bold: true,
          size: 36,
          color: C.navy,
          font: FONT,
        }),
      ],
    }),
    pText(
      `Период: последние ${periodDays} дн. · CMS: WordPress (пилот) · Дата отчёта: ${dateStr}`,
      { color: C.muted, size: 19, after: 180 },
    ),
    calloutBox(
      'Методика и границы наблюдения WordPress-плагина',
      [
        'Все цифры в отчёте рассчитаны детерминированно на основе реальных событий, переданных WordPress-плагином и JS-трекером переходов.',
        'AI-боты (включая ChatGPT-User и Perplexity-User) строго отделены от человеческих AI-переходов.',
        'Статус Verified присваивается только при попадании IP-адреса в официальный CIDR владельца бота. Отсутствие посещений бота не является доказательством его блокировки.',
        'Ограничение WordPress-плагина: PHP не видит статические файлы, ранние блокировки Nginx/WAF/Cloudflare и ответы из full-page CDN/кэша без запуска PHP.',
      ],
      C.accent,
      C.headerBg,
    ),
    sectionHeading('1', 'Сводные показатели'),
    kpiTable,
  ];

  // Bots section
  children.push(sectionHeading('2', 'Активность AI-ботов'));
  if (bots.length === 0) {
    children.push(pText('За выбранный период обращения AI-ботов не зафиксированы.', { color: C.muted }));
  } else {
    const bw = scaleWidths([2.6, 1.8, 1.3, 1.2, 1.2, 1.2, 1.3]);
    children.push(
      new Table({
        width: { size: PAGE_W, type: WidthType.DXA },
        columnWidths: bw,
        rows: [
          headerRow(
            ['Бот', 'Категория', 'Всего', 'Verified', 'Probable', 'Suspicious', '403/404/5xx'],
            bw,
          ),
          ...bots.map(
            (b, i) =>
              new TableRow({
                children: [
                  dataCell(`${b.name} (${b.vendor})`, {
                    width: bw[0],
                    bold: true,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(BOT_CATEGORY_LABELS[b.category] ?? b.category, {
                    width: bw[1],
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(String(b.hits), {
                    width: bw[2],
                    align: AlignmentType.RIGHT,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(String(b.verified), {
                    width: bw[3],
                    align: AlignmentType.RIGHT,
                    color: b.verified > 0 ? C.goodText : C.muted,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(String(b.probable), {
                    width: bw[4],
                    align: AlignmentType.RIGHT,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(String(b.suspicious), {
                    width: bw[5],
                    align: AlignmentType.RIGHT,
                    color: b.suspicious > 0 ? C.poorText : C.muted,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(`${b.err403}/${b.err404}/${b.err5xx}`, {
                    width: bw[6],
                    align: AlignmentType.RIGHT,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                ],
              }),
          ),
        ],
      }),
    );
  }

  // Referrals section
  children.push(sectionHeading('3', 'Переходы людей из AI-систем'));
  if (referrals.length === 0) {
    children.push(
      pText('За выбранный период переходы пользователей по AI-реферерам и UTM не зафиксированы.', {
        color: C.muted,
      }),
    );
  } else {
    const rw = scaleWidths([4, 2, 2, 2]);
    children.push(
      new Table({
        width: { size: PAGE_W, type: WidthType.DXA },
        columnWidths: rw,
        rows: [
          headerRow(['AI-платформа', 'Всего переходов', 'По Referer (Probable)', 'Только UTM (Unverified)'], rw),
          ...referrals.map(
            (r, i) =>
              new TableRow({
                children: [
                  dataCell(r.name, { width: rw[0], bold: true, bg: i % 2 === 1 ? C.zebraBg : undefined }),
                  dataCell(String(r.hits), {
                    width: rw[1],
                    align: AlignmentType.RIGHT,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(String(r.probable), {
                    width: rw[2],
                    align: AlignmentType.RIGHT,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(String(r.unverified), {
                    width: rw[3],
                    align: AlignmentType.RIGHT,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                ],
              }),
          ),
        ],
      }),
    );
  }

  // Top & Error pages
  children.push(sectionHeading('4', 'Страницы и HTTP-статусы (Топ-25)'));
  if (pages.length === 0) {
    children.push(pText('Нет данных по страницам за выбранный период.', { color: C.muted }));
  } else {
    const pw = scaleWidths([4.6, 1.3, 1.3, 1.3, 1.5]);
    children.push(
      new Table({
        width: { size: PAGE_W, type: WidthType.DXA },
        columnWidths: pw,
        rows: [
          headerRow(['URL-путь', 'AI-боты', 'Verified', 'Переходы', '403 / 404 / 5xx'], pw),
          ...pages.slice(0, 25).map(
            (p, i) =>
              new TableRow({
                children: [
                  dataCell(p.urlPath, { width: pw[0], size: 17, bg: i % 2 === 1 ? C.zebraBg : undefined }),
                  dataCell(String(p.botHits), {
                    width: pw[1],
                    align: AlignmentType.RIGHT,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(String(p.verifiedBotHits), {
                    width: pw[2],
                    align: AlignmentType.RIGHT,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(String(p.referralHits), {
                    width: pw[3],
                    align: AlignmentType.RIGHT,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                  dataCell(`${p.status403} / ${p.status404} / ${p.status5xx}`, {
                    width: pw[4],
                    align: AlignmentType.RIGHT,
                    color: p.status403 + p.status5xx > 0 ? C.poorText : C.text,
                    bg: i % 2 === 1 ? C.zebraBg : undefined,
                  }),
                ],
              }),
          ),
        ],
      }),
    );
  }

  // Expert AI conclusion if available
  if (insight) {
    children.push(sectionHeading('5', 'Экспертный разбор ИИ (по реальным данным)'));
    children.push(subHeading('Общий вывод'));
    children.push(pText(insight.executive_summary));
    children.push(subHeading('Доступность сайта для AI-ботов'));
    children.push(pText(insight.bot_access_assessment));
    children.push(subHeading('Подлинность и гигиена трафика'));
    children.push(pText(insight.verification_hygiene));
    children.push(subHeading('Переходы пользователей из ИИ'));
    children.push(pText(insight.referral_performance));

    if (insight.critical_issues.length > 0) {
      children.push(subHeading('Приоритетные рекомендации'));
      const iw = scaleWidths([1.1, 2.5, 3.2, 3.2]);
      children.push(
        new Table({
          width: { size: PAGE_W, type: WidthType.DXA },
          columnWidths: iw,
          rows: [
            headerRow(['Приоритет', 'Задача', 'Факты из данных', 'Что сделать'], iw),
            ...insight.critical_issues.map(
              (issue, idx) =>
                new TableRow({
                  children: [
                    dataCell(issue.priority, {
                      width: iw[0],
                      bold: true,
                      color: issue.priority === 'P1' ? C.poorText : issue.priority === 'P2' ? C.warnText : C.accent,
                      bg: idx % 2 === 1 ? C.zebraBg : undefined,
                    }),
                    dataCell(issue.title, {
                      width: iw[1],
                      bold: true,
                      bg: idx % 2 === 1 ? C.zebraBg : undefined,
                    }),
                    dataCell(issue.evidence, { width: iw[2], bg: idx % 2 === 1 ? C.zebraBg : undefined }),
                    dataCell(issue.action, { width: iw[3], bg: idx % 2 === 1 ? C.zebraBg : undefined }),
                  ],
                }),
            ),
          ],
        }),
      );
    }

    if (insight.plugin_visibility_caveats.length > 0) {
      children.push(
        calloutBox(
          'Ограничения данных WordPress-пилота',
          insight.plugin_visibility_caveats,
          C.warnText,
          C.warnBg,
        ),
      );
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 900, bottom: 900, left: 900, right: 900 } } },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `Системное SEO · ${site.domain} · ${dateStr}`,
                    size: 16,
                    color: C.muted,
                    font: FONT,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                tabStops: [{ type: TabStopType.RIGHT, position: PAGE_W }],
                children: [
                  new TextRun({ text: 'Системное SEO', size: 16, color: C.muted, font: FONT }),
                  new TextRun({ text: '\t', size: 16, color: C.muted, font: FONT }),
                  new TextRun({ text: 'Стр. ', size: 16, color: C.muted, font: FONT }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: C.muted, font: FONT }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const dateTag = new Date().toISOString().slice(0, 10);
  saveAs(blob, `sistemnoe-seo-report-${site.domain}-${dateTag}.docx`);
}