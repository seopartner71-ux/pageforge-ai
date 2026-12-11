import type { AliceParsed, AliceRow } from './parseAliceXlsx';

export type AliceRelevance = 'Высокая' | 'Средняя' | 'Низкая' | 'Вне профиля';
export type AlicePriority = 'P1' | 'P2' | 'P3' | 'Исключить';
export type DataQualityStatus = 'ok' | 'warn' | 'fail';
export type ActionStatus = 'Не начато' | 'В работе' | 'Готово';

export interface AliceQueryItem {
  index: number;
  query: string;
  cluster: string;
  topic: string;
  queryFormat: string;
  relevance: AliceRelevance;
  priority: AlicePriority;
  frequency: number;
  brandStatus: 'Да' | 'Нет' | '—';
  domainCitations: number;
  comment: string;
  raw: AliceRow;
}

export interface AliceClusterRow {
  cluster: string;
  count: number;
  share: number;
  high: number;
  medium: number;
  low: number;
  outOfProfile: number;
  whatToDo: string;
}

export interface AliceTopicRow {
  topic: string;
  cluster: string;
  relevance: AliceRelevance;
  priority: AlicePriority;
  count: number;
  referenceCount: number;
  materialType: string;
  mustInclude: string;
  schemaOrg: string;
}

export interface AliceDataQualityCheck {
  id: string;
  num: number;
  check: string;
  observed: string;
  conclusion: string;
  action: string;
  status: DataQualityStatus;
}

export interface AliceActionStage {
  stage: string;
  task: string;
  result: string;
  timeline: string;
  priority: 'Критично' | 'Высокий' | 'Средний';
  metric: string;
  status: ActionStatus;
}

export interface AliceGlossaryItem {
  term: string;
  meaning: string;
}

export interface AliceReportModel {
  reportBrand: 'Системное SEO';
  reportDate: string;
  brand: string;
  domain: string;
  niche: string;
  region: string;
  sourceFileName: string;
  aiEnriched: boolean;
  parsed: AliceParsed;
  referenceFormatLabel: string;
  queries: AliceQueryItem[];
  clusters: AliceClusterRow[];
  topics: AliceTopicRow[];
  dataQuality: {
    checks: AliceDataQualityCheck[];
    verdict: string;
    overallStatus: DataQualityStatus;
    measurementReliable: boolean;
  };
  summary: {
    totalQueries: number;
    activeClusters: number;
    targetPages: number;
    p1Count: number;
    p1Share: number;
    referenceCount: number;
    referenceShare: number;
    excludedCount: number;
    otherRegionGeoCount: number;
  };
  conclusions: string[];
  actionPlan: AliceActionStage[];
  glossary: AliceGlossaryItem[];
  clusterAdviceMap: Record<string, string>;
  topicMetaMap: Record<string, { materialType: string; mustInclude: string; schemaOrg: string }>;
}

export const REPORT_BRAND = 'Системное SEO' as const;

export function relevanceToPriority(rel: AliceRelevance): AlicePriority {
  if (rel === 'Высокая') return 'P1';
  if (rel === 'Средняя') return 'P2';
  if (rel === 'Низкая') return 'P3';
  return 'Исключить';
}

export function normalizeRelevance(val: string): AliceRelevance {
  const v = (val || '').trim().toLowerCase();
  if (v.startsWith('выс')) return 'Высокая';
  if (v.startsWith('сред')) return 'Средняя';
  if (v.startsWith('низ')) return 'Низкая';
  return 'Вне профиля';
}

const RU_CITIES_RE = /(?<![а-яёa-z])(москв[а-яё]*|санкт-петербург[а-яё]*|спб|питер[а-яё]*|екатеринбург[а-яё]*|новосибирск[а-яё]*|казан[а-яё]*|нижн[а-яё]*\s+новгород[а-яё]*|челябинск[а-яё]*|самар[а-яё]*|омск[а-яё]*|ростов[а-яё]*|уф[аеуы]|перм[а-яё]*|красноярск[а-яё]*|воронеж[а-яё]*|волгоград[а-яё]*|краснодар[а-яё]*|тюмен[а-яё]*|тул[аеуы]|сочи|иркутск[а-яё]*|барнаул[а-яё]*|ярославл[а-яё]*|томск[а-яё]*|кемеров[а-яё]*|оренбург[а-яё]*|рязан[а-яё]*|ижевск[а-яё]*|ульяновск[а-яё]*|хабаровск[а-яё]*|владивосток[а-яё]*)(?![а-яёa-z])/iu;

function detectQueryFormat(q: string): string {
  const s = q.toLowerCase();
  if (/\bмкб\b|\bмкб[-\s]?10\b|шифр\s+мкб/.test(s)) return 'Код МКБ-10';
  if (/купить|цена|стоимость|заказать|прайс|сколько стоит|услуг|записаться|прием|приём|лечение/.test(s)) return 'Коммерческий / услуга';
  if (/отзыв|рейтинг|лучш|сравнен|плюсы и минусы|что выбрать/.test(s)) return 'Сравнение / отзывы';
  if (/какой врач|кто лечит|кто такой|что делает врач/.test(s)) return 'Выбор специалиста';
  if (/где находится|анатоми|строение/.test(s)) return 'Где находится / справка';
  if (/симптом|причин|болит|ноет|почему/.test(s)) return 'Симптом / проблема';
  if (/что такое|что это|определение|как работает|как выбрать|инструкц|гост|снип|код /.test(s)) return 'Что это / справка';
  return 'Короткий термин';
}

function isReferenceFormat(fmt: string): boolean {
  return /мкб|справк|определен|где находится|гост/i.test(fmt);
}

function detectOtherGeo(query: string, region: string): string | null {
  const m = query.match(RU_CITIES_RE);
  if (!m) return null;
  const found = m[0].toLowerCase();
  if (region && region.toLowerCase().includes(found.slice(0, 4))) return null;
  return m[0];
}

export function evaluateDataQuality(
  parsed: AliceParsed,
  region: string,
  excludedCount: number,
  otherGeoCount: number,
): AliceReportModel['dataQuality'] {
  const { queries, totalFrequency, rowsWithFrequency, answeredQueries, rowsWithSources, totalCitations } = parsed.totals;
  const checks: AliceDataQualityCheck[] = [];

  // 1. Wordstat frequency
  const freqStatus: DataQualityStatus = totalFrequency === 0
    ? 'fail'
    : rowsWithFrequency < Math.ceil(queries * 0.5) ? 'warn' : 'ok';
  checks.push({
    id: 'frequency',
    num: 1,
    check: 'Частотность Wordstat',
    observed: totalFrequency === 0
      ? `0 у всех ${queries} запросов`
      : `Заполнена у ${rowsWithFrequency} из ${queries} запросов (сумма ${totalFrequency.toLocaleString('ru-RU')})`,
    conclusion: totalFrequency === 0
      ? 'Не реальность: данные частотности не подтянулись'
      : freqStatus === 'warn'
        ? 'Часть запросов без частотности — приоритизация неполная'
        : 'Частотности присутствуют и пригодны для приоритизации',
    action: totalFrequency === 0
      ? 'Заново получить частотности (Wordstat / Яндекс Директ) для всех запросов'
      : freqStatus === 'warn'
        ? 'Дособрать частотность по оставшимся запросам перед итоговым отчётом'
        : 'Использовать частотность для оценки спроса по кластерам',
    status: freqStatus,
  });

  // 2. Sources table
  const srcStatus: DataQualityStatus = totalCitations === 0
    ? 'fail'
    : rowsWithSources < Math.ceil(queries * 0.3) ? 'warn' : 'ok';
  checks.push({
    id: 'sources',
    num: 2,
    check: 'Таблица источников',
    observed: totalCitations === 0
      ? (parsed.columns.hasSourcesColumn ? 'Колонка есть, но источников нет (0 ссылок)' : 'Колонка «Источники» отсутствует в файле')
      : `${totalCitations} ссылок на ${parsed.topDomains.length} доменов (${rowsWithSources} из ${queries} запросов)`,
    conclusion: totalCitations === 0
      ? 'Алиса «ничего не процитировала»: для полноценного замера это признак пустой выгрузки'
      : srcStatus === 'warn'
        ? 'Источники выгрузились не по всем запросам'
        : 'Список цитируемых доменов собран корректно',
    action: totalCitations === 0
      ? 'Повторить сбор ответов Алисы с выгрузкой ссылок-источников и проверить Нейростатистику Вебмастера'
      : srcStatus === 'warn'
        ? 'Проверить запросы без источников при следующем замере'
        : 'Сравнить цитируемые домены-конкуренты со своим сайтом',
    status: srcStatus,
  });

  // 3. Brand mentions / AI answers
  const ansStatus: DataQualityStatus = answeredQueries === 0
    ? 'fail'
    : answeredQueries < queries ? 'warn' : 'ok';
  checks.push({
    id: 'mentions',
    num: 3,
    check: 'Упоминания бренда и ответы Алисы',
    observed: answeredQueries === 0
      ? (parsed.columns.hasAnswerColumn ? 'Тексты ответов Алисы пусты во всех строках («—»)' : 'Колонка «Ответ ИИ» отсутствует в файле')
      : `Ответы получены по ${answeredQueries} из ${queries} запросов; упоминаний бренда: ${parsed.totals.brandMentions}`,
    conclusion: answeredQueries === 0
      ? 'Нет данных об ответах, а не «0% видимости»'
      : ansStatus === 'warn'
        ? `Видимость рассчитана только по ${answeredQueries} запросам с ответом`
        : 'Упоминания бренда посчитаны по фактическим текстам ответов Алисы',
    action: answeredQueries === 0
      ? 'Различать в отчёте «не проверялось / нет ответа» и «проверено, упоминаний нет»; выполнить замер заново'
      : ansStatus === 'warn'
        ? 'Дособрать ответы Алисы по оставшимся запросам'
        : 'Отслеживать динамику упоминаний по тем же запросам раз в 4 недели',
    status: ansStatus,
  });

  // 4. Top-10 queries chart validity
  const top10Status: DataQualityStatus = totalFrequency === 0 ? 'fail' : 'ok';
  checks.push({
    id: 'top10',
    num: 4,
    check: 'Топ-10 запросов по частотности',
    observed: totalFrequency === 0
      ? 'Все значения равны 0 — рейтинг вырождается в случайный/алфавитный порядок'
      : `Макс. частотность в топе: ${Math.max(...parsed.rows.map((r) => r.frequency)).toLocaleString('ru-RU')}`,
    conclusion: totalFrequency === 0
      ? 'График «Топ-10 по частотности» не несёт смысла и скрыт из рекомендаций'
      : 'Рейтинг топ-запросов отражает реальный спрос',
    action: totalFrequency === 0
      ? 'Строить Топ-10 только после загрузки реальной частотности Wordstat'
      : 'Приоритизировать высокочастотные запросы без упоминания бренда',
    status: top10Status,
  });

  // 5. Semantic relevance / noise
  const noiseShare = queries > 0 ? excludedCount / queries : 0;
  const semStatus: DataQualityStatus = excludedCount > 0 || otherGeoCount > 0
    ? (noiseShare >= 0.05 || otherGeoCount > 0 ? 'warn' : 'ok')
    : 'ok';
  checks.push({
    id: 'semantics',
    num: 5,
    check: 'Релевантность семантики',
    observed: excludedCount > 0 || otherGeoCount > 0
      ? `Найдено вне профиля / шум: ${excludedCount} (${Math.round(noiseShare * 100)}%), гео-хвостов других регионов: ${otherGeoCount}`
      : 'Явного шума и чужих гео-хвостов не выявлено (проверить после ИИ-разбора)',
    conclusion: excludedCount > 0 || otherGeoCount > 0
      ? 'Замер искажён: знаменатель завышен нерелевантными запросами'
      : 'Семантика выглядит однородной по профилю компании',
    action: excludedCount > 0 || otherGeoCount > 0
      ? 'Очистить семантику: вкладка «Запросы» → фильтр «Исключить» и проверить гео-хвосты'
      : 'Поддерживать список запросов в актуальном состоянии перед повторным замером',
    status: semStatus,
  });

  // 6. Measurement region
  const regClean = region.trim();
  const regStatus: DataQualityStatus = regClean ? 'ok' : 'warn';
  checks.push({
    id: 'region',
    num: 6,
    check: 'Регион замера',
    observed: regClean ? `Зафиксирован регион: ${regClean}` : 'В параметрах отчёта не указан',
    conclusion: regClean
      ? 'Регион учтён при оценке гео-запросов и рекомендациях'
      : 'Для ИИ-ответов Алисы и локальных площадок регион критичен',
    action: regClean
      ? 'При повторных замерах фиксировать тот же регион для сопоставимости'
      : 'Указать целевой регион компании и мерить видимость строго по нему',
    status: regStatus,
  });

  // 7. Sources and measurement dates (only when file metadata is known)
  const files = parsed.sourceFiles || [];
  if (files.length) {
    const dates = files.flatMap((f) => [f.dateFrom, f.dateTo]).filter(Boolean).sort();
    const from = dates[0], to = dates[dates.length - 1];
    const spreadDays = from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) : null;
    const filesText = files.map((f) => `${f.label}: ${f.rows} запр., с ответом ${f.answered}`).join('; ');
    const merged = parsed.mergedDuplicates || 0;
    const status: DataQualityStatus = spreadDays !== null && spreadDays > 14 ? 'warn' : 'ok';
    checks.push({
      id: 'sources-dates',
      num: 7,
      check: 'Источники и даты замера',
      observed: `${filesText}${merged ? `; совпадающих запросов: ${merged}` : ''}${from ? `; замер ${from === to ? from : `${from} – ${to}`}${spreadDays ? ` (${spreadDays} дн.)` : ''}` : '; даты замера в файлах нет'}`,
      conclusion: status === 'warn'
        ? 'Замер растянут во времени: ответы Алисы могли измениться, ранние и поздние ответы сравнимы с оговоркой'
        : from ? 'Замер сделан в сжатые сроки, ответы сопоставимы' : 'Дата ответов неизвестна — фиксируйте дату выгрузки вручную',
      action: status === 'warn'
        ? 'Для повторного замера собирать все ответы за 1–7 дней'
        : 'При повторном замере использовать те же источники и тот же интервал',
      status,
    });
  }

  const failCount = checks.filter((c) => c.status === 'fail').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const measurementReliable = answeredQueries > 0 && totalCitations > 0;
  const overallStatus: DataQualityStatus = failCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'ok';

  const verdict = !measurementReliable
    ? 'Итог: выгрузку можно использовать как список запросов для структуры и контент-плана, но не как оценку видимости. Базовый замер нужно сделать заново (этап 1 плана работ).'
    : overallStatus === 'warn'
      ? 'Итог: замер пригоден для анализа видимости с учётом оговорок выше (проверьте очистку шума, частотность и регион).'
      : 'Итог: данные выгрузки полные и пригодны для оценки видимости бренда и сравнения с конкурентами.';

  return { checks, verdict, overallStatus, measurementReliable };
}

export function buildDefaultGlossary(hasMkb: boolean): AliceGlossaryItem[] {
  const items: AliceGlossaryItem[] = [
    { term: 'Видимость в Алисе', meaning: 'Доля запросов, в ответе на которые Алиса называет вашу компанию' },
    { term: 'Цитирование домена', meaning: 'Алиса ставит ссылку на ваш сайт как на источник ответа' },
    { term: 'Wordstat / частотность', meaning: 'Сколько раз в месяц люди ищут запрос в Яндексе' },
    { term: 'Кластер', meaning: 'Группа запросов об одном и том же' },
    { term: 'Релевантность бизнесу', meaning: 'Насколько запрос связан с услугами компании: Высокая, Средняя, Низкая, Вне профиля' },
    { term: 'Приоритет P1 / P2 / P3', meaning: 'P1 делаем первыми, P3 — позже; «Исключить» — убрать из работы' },
  ];
  if (hasMkb) {
    items.push({ term: 'МКБ-10', meaning: 'Международная классификация болезней: шифр диагноза, например M54.2' });
    items.push({ term: 'YMYL', meaning: '«Ваше здоровье или деньги»: темы, где ошибка вредит человеку; к таким страницам у поисковых и ИИ-систем строгие требования' });
  }
  items.push(
    { term: 'E-E-A-T', meaning: 'Опыт, экспертность, авторитетность, доверие: автор-эксперт, лицензии, источники, дата проверки' },
    { term: 'Schema.org', meaning: 'Разметка в коде страницы, которая объясняет роботу, что на ней: услуга, организация, товар, FAQ' },
    { term: 'FAQPage', meaning: 'Разметка блока «вопрос — ответ»' },
    { term: 'sameAs', meaning: 'Ссылки в разметке на официальные профили компании в других местах' },
    { term: 'Нейростатистика', meaning: 'Раздел Яндекс Вебмастера с данными об ответах нейросетей Яндекса' },
  );
  return items;
}

function defaultClusterAdvice(cluster: string, outOfProfile: boolean): string {
  if (outOfProfile) return 'Не вести в работу: убрать из семантики, чтобы не искажать замер видимости.';
  if (/услуг|коммерч|товар|продукт/i.test(cluster)) {
    return 'Коммерческое ядро: отдельная страница на услугу/категорию, цены, сроки, гарантии, кейсы, FAQ и отзывы.';
  }
  if (/сравнен|отзыв/i.test(cluster)) {
    return 'Сравнительные обзоры и карточки на профильных площадках отзывов с фактами и характеристиками.';
  }
  return 'Объединить в посадочную страницу или экспертный хаб с прямым ответом в начале, FAQ и ссылкой на основную услугу.';
}

function defaultTopicMeta(relevance: AliceRelevance, queryFormat: string): { materialType: string; mustInclude: string; schemaOrg: string } {
  if (relevance === 'Вне профиля') {
    return { materialType: 'Не создавать', mustInclude: '—', schemaOrg: '—' };
  }
  if (/коммерч|услуг/i.test(queryFormat) || relevance === 'Высокая') {
    return {
      materialType: 'Посадочная страница услуги / раздела',
      mustInclude: 'Суть предложения, цены/условия, этапы, преимущества с фактами, автор/эксперт, FAQ, контакты',
      schemaOrg: 'Service / Product + Organization + FAQPage',
    };
  }
  if (relevance === 'Средняя') {
    return {
      materialType: 'Экспертная статья / хаб',
      mustInclude: 'Прямой ответ в первом абзаце, структурированные блоки, FAQ, внутренняя ссылка на страницу услуги',
      schemaOrg: 'Article + FAQPage + BreadcrumbList',
    };
  }
  return {
    materialType: 'Справочный блок / статья',
    mustInclude: 'Краткое определение и ссылка на профильный раздел (не размножать под каждую словоформу)',
    schemaOrg: 'Article',
  };
}

function buildDefaultConclusions(
  parsed: AliceParsed,
  dq: AliceReportModel['dataQuality'],
  summary: AliceReportModel['summary'],
  region: string,
): string[] {
  const list: string[] = [];
  if (!dq.measurementReliable) {
    list.push(
      `1. Замер видимости необходимо повторить. В выгрузке отсутствуют ${parsed.totals.answeredQueries === 0 ? 'тексты ответов Алисы' : 'источники цитирования'}${parsed.totals.totalFrequency === 0 ? ' и частотности Wordstat (везде 0)' : ''}. Показатель «0% видимости» в такой ситуации — сбой выгрузки, а не фактическая оценка бренда.`,
    );
  } else {
    list.push(
      `1. Текущая видимость бренда в ответах Алисы — ${parsed.totals.visibilityPct}% (${parsed.totals.brandMentions} из ${parsed.totals.answeredQueries} запросов с ответом), доля цитирований домена ${parsed.domain} — ${parsed.totals.citationSharePct ?? 0}% (${parsed.totals.brandCitations} из ${parsed.totals.totalCitations} ссылок).`,
    );
  }
  if (parsed.totals.totalFrequency === 0) {
    list.push(
      '2. «Топ-10 запросов по частотности» по текущей выгрузке строить нельзя: все значения равны 0, поэтому порядок строк случайный. Приоритизацию строим по бизнес-релевантности (P1–P3), а частотности подтягиваем на этапе перезамера.',
    );
  }
  if (summary.excludedCount > 0 || summary.otherRegionGeoCount > 0) {
    list.push(
      `3. Семантика требует чистки: ${summary.excludedCount} запросов вне профиля / шум и ${summary.otherRegionGeoCount} запросов с гео-хвостами других регионов. Их нужно убрать до следующего замера, чтобы не завышать знаменатель.`,
    );
  }
  list.push(
    `${list.length + 1}. ${summary.totalQueries} запросов сводятся к ${summary.targetPages} страницам-целям (из них ${summary.p1Count} запросов приоритета P1 — ${Math.round(summary.p1Share * 100)}%). Не нужно создавать отдельную страницу под каждую словоформу: объединяйте их в структурированные страницы с прямым ответом и FAQ.`,
  );
  if (parsed.topDomains.length > 0) {
    const nonBrand = parsed.topDomains.filter((d) => !d.isBrand).slice(0, 5).map((d) => d.domain);
    if (nonBrand.length) {
      list.push(
        `${list.length + 1}. Основные домены-источники Алисы в нише: ${nonBrand.join(', ')}. Проверьте представленность бренда на авторитетных отраслевых площадках и карточках в Яндекс Бизнес и 2ГИС${region ? ` (${region})` : ''}.`,
      );
    }
  } else {
    list.push(
      `${list.length + 1}. Вместо шаблонных советов (вроде Wikipedia/Wikidata) для роста упоминаний в Алисе приоритетны профильные площадки ниши, Яндекс Бизнес, 2ГИС, отраслевые каталоги и сильные экспертные страницы на собственном сайте с разметкой Schema.org.`,
    );
  }
  return list;
}

function buildDefaultActionPlan(dq: AliceReportModel['dataQuality'], region: string): AliceActionStage[] {
  const stages: AliceActionStage[] = [];
  let step = 1;
  if (!dq.measurementReliable || dq.checks.some((c) => c.id === 'frequency' && c.status === 'fail')) {
    stages.push({
      stage: `${step++}. Перезамер`,
      task: `Получить полные ответы Алисы со ссылками-источниками, частотности Wordstat и зафиксировать регион${region ? ` (${region})` : ''}`,
      result: 'Таблица «запрос — частотность — ответ — источники — бренд» без пустых полей',
      timeline: 'Неделя 1',
      priority: 'Критично',
      metric: '100% запросов с частотностью и ответом Алисы',
      status: 'Не начато',
    });
  }
  stages.push(
    {
      stage: `${step++}. Чистка семантики`,
      task: 'Убрать запросы «Вне профиля», опечатки, чужие города; склеить словоформы в страницы-цели',
      result: 'Рабочее ядро по темам (см. вкладку «Темы и страницы»)',
      timeline: 'Неделя 1',
      priority: 'Критично',
      metric: 'Запросы в статусе «Исключить» убраны из мониторинга',
      status: 'Не начато',
    },
    {
      stage: `${step++}. Технический фундамент`,
      task: 'Проверить robots.txt (доступ для YandexBot), заполнить Яндекс Бизнес и 2ГИС, внедрить Schema.org Organization + sameAs, реквизиты и лицензии',
      result: 'Сайт и карточка компании корректно распознаются поиском и ИИ',
      timeline: 'Недели 1–3',
      priority: 'Высокий',
      metric: 'Валидная микроразметка и заполненные профили на картах',
      status: 'Не начато',
    },
    {
      stage: `${step++}. Контент P1`,
      task: 'Усилить или создать приоритетные страницы услуг/ключевых тем P1: прямые ответы, характеристики, цены, кейсы, эксперт-автор, FAQ',
      result: 'Коммерческие и профильные страницы, готовые к цитированию Алисой',
      timeline: 'Недели 2–6',
      priority: 'Высокий',
      metric: 'Опубликованные страницы P1; рост цитирований домена',
      status: 'Не начато',
    },
    {
      stage: `${step++}. Контент P2–P3`,
      task: 'Подготовить экспертные статьи и справочные блоки с перелинковкой на коммерческие страницы P1',
      result: 'Информационный слой, ведущий к целевым услугам',
      timeline: 'Недели 6–12',
      priority: 'Средний',
      metric: 'Индексация статей, переходы на страницы P1',
      status: 'Не начато',
    },
    {
      stage: `${step++}. Внешние упоминания`,
      task: 'Обновить профили, отзывы и экспертные публикации на релевантных отраслевых площадках и агрегаторах',
      result: 'Устойчивые упоминания бренда за пределами сайта',
      timeline: 'Недели 4–12',
      priority: 'Высокий',
      metric: 'Число внешних упоминаний и доля ответов Алисы с брендом',
      status: 'Не начато',
    },
    {
      stage: `${step++}. Повторный замер`,
      task: 'Повторить замер по очищенному списку запросов и тому же региону',
      result: 'Динамика видимости и цитирований относительно базовой точки',
      timeline: 'Каждые 4 недели',
      priority: 'Средний',
      metric: 'Видимость бренда (%), цитирования домена, доля среди конкурентов',
      status: 'Не начато',
    },
  );
  return stages;
}

/** Recompute all deterministic aggregations (clusters, topics, summary, data quality) from queries. */
export function recomputeAliceReport(
  base: Omit<AliceReportModel, 'clusters' | 'topics' | 'dataQuality' | 'summary'> & {
    conclusions?: string[];
    actionPlan?: AliceActionStage[];
  },
): AliceReportModel {
  const queries: AliceQueryItem[] = base.queries.map((q, idx) => ({
    ...q,
    index: idx + 1,
    priority: relevanceToPriority(q.relevance),
  }));

  const totalQueries = queries.length;
  const hasMkb = queries.some((q) => q.queryFormat === 'Код МКБ-10');
  const referenceFormatLabel = hasMkb ? 'Код МКБ-10' : 'Справочные / определения';

  // Clusters aggregation
  const clusterMap = new Map<string, {
    count: number; high: number; medium: number; low: number; outOfProfile: number;
  }>();
  for (const q of queries) {
    const key = q.cluster || 'Без кластера';
    const entry = clusterMap.get(key) ?? { count: 0, high: 0, medium: 0, low: 0, outOfProfile: 0 };
    entry.count++;
    if (q.relevance === 'Высокая') entry.high++;
    else if (q.relevance === 'Средняя') entry.medium++;
    else if (q.relevance === 'Низкая') entry.low++;
    else entry.outOfProfile++;
    clusterMap.set(key, entry);
  }

  const clusters: AliceClusterRow[] = Array.from(clusterMap.entries())
    .map(([cluster, st]) => {
      const isNoise = cluster.toLowerCase().includes('вне профиля') || st.outOfProfile === st.count;
      return {
        cluster,
        count: st.count,
        share: totalQueries > 0 ? st.count / totalQueries : 0,
        high: st.high,
        medium: st.medium,
        low: st.low,
        outOfProfile: st.outOfProfile,
        whatToDo: base.clusterAdviceMap[cluster] || defaultClusterAdvice(cluster, isNoise),
      };
    })
    .sort((a, b) => {
      const aNoise = a.cluster.toLowerCase().includes('вне профиля') ? 1 : 0;
      const bNoise = b.cluster.toLowerCase().includes('вне профиля') ? 1 : 0;
      if (aNoise !== bNoise) return aNoise - bNoise;
      if (b.high !== a.high) return b.high - a.high;
      return b.count - a.count;
    });

  // Topics aggregation
  const topicMap = new Map<string, {
    cluster: string;
    relevances: AliceRelevance[];
    formats: string[];
    count: number;
    referenceCount: number;
  }>();
  for (const q of queries) {
    const key = q.topic || q.query;
    const entry = topicMap.get(key) ?? {
      cluster: q.cluster,
      relevances: [],
      formats: [],
      count: 0,
      referenceCount: 0,
    };
    entry.count++;
    entry.relevances.push(q.relevance);
    entry.formats.push(q.queryFormat);
    if (hasMkb ? q.queryFormat === 'Код МКБ-10' : isReferenceFormat(q.queryFormat)) {
      entry.referenceCount++;
    }
    topicMap.set(key, entry);
  }

  const relRank: Record<AliceRelevance, number> = {
    'Высокая': 3,
    'Средняя': 2,
    'Низкая': 1,
    'Вне профиля': 0,
  };

  const topics: AliceTopicRow[] = Array.from(topicMap.entries())
    .map(([topic, info]) => {
      // Dominant relevance (highest priority present unless all are out of profile)
      const bestRel = info.relevances.reduce<AliceRelevance>(
        (best, cur) => (relRank[cur] > relRank[best] ? cur : best),
        'Вне профиля',
      );
      const custom = base.topicMetaMap[topic];
      const def = defaultTopicMeta(bestRel, info.formats[0] || '');
      return {
        topic,
        cluster: info.cluster,
        relevance: bestRel,
        priority: relevanceToPriority(bestRel),
        count: info.count,
        referenceCount: info.referenceCount,
        materialType: custom?.materialType || def.materialType,
        mustInclude: custom?.mustInclude || def.mustInclude,
        schemaOrg: custom?.schemaOrg || def.schemaOrg,
      };
    })
    .sort((a, b) => {
      const pOrder: Record<AlicePriority, number> = { P1: 0, P2: 1, P3: 2, 'Исключить': 3 };
      if (pOrder[a.priority] !== pOrder[b.priority]) return pOrder[a.priority] - pOrder[b.priority];
      return b.count - a.count;
    });

  const p1Count = queries.filter((q) => q.priority === 'P1').length;
  const excludedCount = queries.filter((q) => q.priority === 'Исключить').length;
  const referenceCount = queries.filter((q) =>
    hasMkb ? q.queryFormat === 'Код МКБ-10' : isReferenceFormat(q.queryFormat),
  ).length;
  const otherRegionGeoCount = queries.filter((q) => /^гео-хвост/i.test(q.comment.trim())).length;
  const activeClusters = clusters.filter((c) => !c.cluster.toLowerCase().includes('вне профиля')).length;
  const targetPages = topics.filter((t) => t.priority !== 'Исключить').length;

  const summary: AliceReportModel['summary'] = {
    totalQueries,
    activeClusters,
    targetPages,
    p1Count,
    p1Share: totalQueries > 0 ? p1Count / totalQueries : 0,
    referenceCount,
    referenceShare: totalQueries > 0 ? referenceCount / totalQueries : 0,
    excludedCount,
    otherRegionGeoCount,
  };

  const dataQuality = evaluateDataQuality(base.parsed, base.region, excludedCount, otherRegionGeoCount);
  const conclusions = base.conclusions && base.conclusions.length
    ? base.conclusions
    : buildDefaultConclusions(base.parsed, dataQuality, summary, base.region);
  const actionPlan = base.actionPlan && base.actionPlan.length
    ? base.actionPlan
    : buildDefaultActionPlan(dataQuality, base.region);
  const glossary = base.glossary && base.glossary.length
    ? base.glossary
    : buildDefaultGlossary(hasMkb);

  return {
    ...base,
    referenceFormatLabel,
    queries,
    clusters,
    topics,
    dataQuality,
    summary,
    conclusions,
    actionPlan,
    glossary,
  };
}

/** Build immediate deterministic report right after XLSX upload (before optional AI enrichment). */
export function buildInitialAliceReport(
  parsed: AliceParsed,
  opts: { niche: string; region: string },
): AliceReportModel {
  const queries: AliceQueryItem[] = parsed.rows.map((r, idx) => {
    const fmt = detectQueryFormat(r.query);
    const otherGeo = detectOtherGeo(r.query, opts.region);
    const isTooShort = r.query.trim().length <= 3;
    const relevance: AliceRelevance = isTooShort
      ? 'Вне профиля'
      : otherGeo
        ? 'Низкая'
        : fmt === 'Коммерческий / услуга'
          ? 'Высокая'
          : isReferenceFormat(fmt)
            ? 'Низкая'
            : 'Средняя';

    const cluster = relevance === 'Вне профиля'
      ? 'Вне профиля / шум'
      : fmt === 'Коммерческий / услуга'
        ? 'Услуги и коммерческий спрос'
        : fmt === 'Сравнение / отзывы'
          ? 'Сравнение и отзывы'
          : isReferenceFormat(fmt)
            ? 'Справочные и определения'
            : 'Профильные темы и вопросы';

    const comment = isTooShort
      ? 'Короткий или нечитаемый запрос: проверить и исключить из семантики'
      : otherGeo
        ? `Гео-хвост другого региона (${otherGeo}): проверить, работает ли компания в этом городе`
        : '';

    const brandStatus: 'Да' | 'Нет' | '—' = !r.hasAnswer && !r.brandCited
      ? '—'
      : r.brandMentioned ? 'Да' : 'Нет';

    return {
      index: idx + 1,
      query: r.query,
      cluster,
      topic: relevance === 'Вне профиля' ? 'Вне профиля / шум' : r.query,
      queryFormat: fmt,
      relevance,
      priority: relevanceToPriority(relevance),
      frequency: r.frequency,
      brandStatus,
      domainCitations: r.citedDomains.filter((d) => d === parsed.domain || d.endsWith('.' + parsed.domain)).length,
      comment,
      raw: r,
    };
  });

  return recomputeAliceReport({
    reportBrand: REPORT_BRAND,
    reportDate: new Date().toLocaleDateString('ru-RU'),
    brand: parsed.brand,
    domain: parsed.domain,
    niche: opts.niche.trim(),
    region: opts.region.trim(),
    sourceFileName: parsed.sourceFileName,
    aiEnriched: false,
    parsed,
    referenceFormatLabel: 'Справочные / определения',
    queries,
    conclusions: [],
    actionPlan: [],
    glossary: [],
    clusterAdviceMap: {},
    topicMetaMap: {},
  });
}

export interface AiAliceEnrichmentPayload {
  niche_summary?: string;
  queries: Array<{
    index: number;
    cluster: string;
    topic: string;
    query_format: string;
    relevance: string;
    comment: string;
  }>;
  cluster_advice: Array<{ cluster: string; what_to_do: string }>;
  topic_specs: Array<{ topic: string; material_type: string; must_include: string; schema_org: string }>;
  conclusions: string[];
  action_plan: Array<{
    stage: string;
    task: string;
    result: string;
    timeline: string;
    priority: 'Критично' | 'Высокий' | 'Средний';
    metric: string;
  }>;
  glossary_extra?: Array<{ term: string; meaning: string }>;
}

/** Merge server AI classification and synthesis into the report, preserving deterministic counts & formulas. */
export function applyAiEnrichment(
  current: AliceReportModel,
  payload: AiAliceEnrichmentPayload,
): AliceReportModel {
  const byIndex = new Map<number, AiAliceEnrichmentPayload['queries'][number]>();
  for (const item of payload.queries ?? []) {
    byIndex.set(item.index, item);
  }

  const updatedQueries: AliceQueryItem[] = current.queries.map((q) => {
    const ai = byIndex.get(q.index);
    if (!ai) return q;
    const rel = normalizeRelevance(ai.relevance);
    const cluster = rel === 'Вне профиля'
      ? 'Вне профиля / шум'
      : (ai.cluster?.trim() || q.cluster);
    const topic = rel === 'Вне профиля'
      ? 'Вне профиля / шум'
      : (ai.topic?.trim() || q.topic);
    return {
      ...q,
      cluster,
      topic,
      queryFormat: ai.query_format?.trim() || q.queryFormat,
      relevance: rel,
      priority: relevanceToPriority(rel),
      comment: (ai.comment ?? '').trim(),
    };
  });

  const clusterAdviceMap: Record<string, string> = { ...current.clusterAdviceMap };
  for (const c of payload.cluster_advice ?? []) {
    if (c.cluster?.trim() && c.what_to_do?.trim()) {
      clusterAdviceMap[c.cluster.trim()] = c.what_to_do.trim();
    }
  }

  const topicMetaMap: Record<string, { materialType: string; mustInclude: string; schemaOrg: string }> = {
    ...current.topicMetaMap,
  };
  for (const t of payload.topic_specs ?? []) {
    if (t.topic?.trim()) {
      topicMetaMap[t.topic.trim()] = {
        materialType: t.material_type?.trim() || 'Посадочная страница',
        mustInclude: t.must_include?.trim() || '—',
        schemaOrg: t.schema_org?.trim() || 'WebPage',
      };
    }
  }

  const hasMkb = updatedQueries.some((q) => q.queryFormat === 'Код МКБ-10');
  const baseGlossary = buildDefaultGlossary(hasMkb);
  const seenTerms = new Set(baseGlossary.map((g) => g.term.toLowerCase()));
  for (const extra of payload.glossary_extra ?? []) {
    const term = extra.term?.trim();
    const meaning = extra.meaning?.trim();
    if (term && meaning && !seenTerms.has(term.toLowerCase())) {
      baseGlossary.push({ term, meaning });
      seenTerms.add(term.toLowerCase());
    }
  }

  const actionPlan: AliceActionStage[] = (payload.action_plan ?? [])
    .filter((s) => s.stage?.trim() && s.task?.trim())
    .map((s) => ({
      stage: s.stage.trim(),
      task: s.task.trim(),
      result: (s.result || '').trim(),
      timeline: (s.timeline || '').trim(),
      priority: s.priority === 'Критично' || s.priority === 'Высокий' || s.priority === 'Средний'
        ? s.priority : 'Средний',
      metric: (s.metric || '').trim(),
      status: 'Не начато' as const,
    }));

  const cleanConclusions = (payload.conclusions ?? [])
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c, idx) => (/^\d+\./.test(c) ? c : `${idx + 1}. ${c}`));

  return recomputeAliceReport({
    ...current,
    niche: current.niche || (payload.niche_summary?.trim() ?? ''),
    aiEnriched: true,
    queries: updatedQueries,
    clusterAdviceMap,
    topicMetaMap,
    conclusions: cleanConclusions,
    actionPlan,
    glossary: baseGlossary,
  });
}