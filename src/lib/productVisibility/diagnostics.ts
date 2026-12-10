import type { Confidence, Issue, PlanTask, Priority } from './types';
import type { StudyMetrics } from './metrics';
import { median } from './metrics';

const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(d)}%`);
const n0 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Math.round(v).toLocaleString('ru-RU'));

/** Минимум кликов в выборке, чтобы выводы о CTR считались статистически устойчивыми. */
export const MIN_CLICKS_FOR_CONFIRMED_CTR = 100;

/**
 * Приоритет = масштаб (доля затронутых показов/товаров, 0..1) × вес сценария × достоверность.
 * Критический — только для подтверждённой проблемы с большим масштабом; гипотеза не выше «Среднего».
 */
export function priorityFor(impact: number, confidence: Confidence, weight: 1 | 2 | 3): Priority {
  const conf = confidence === 'confirmed' ? 1 : confidence === 'anomaly' ? 0.7 : 0.45;
  const score = Math.min(1, Math.max(0, impact)) * (weight / 3) * conf;
  let p: Priority = score >= 0.45 ? 'critical' : score >= 0.25 ? 'high' : score >= 0.08 ? 'medium' : 'low';
  if (p === 'critical' && confidence !== 'confirmed') p = 'high';
  if (confidence === 'hypothesis' && (p === 'high' || p === 'critical')) p = 'medium';
  return p;
}

export function buildIssues(m: StudyMetrics): Issue[] {
  const out: Issue[] = [];
  const s = m.search;
  if (s && s.totals.impressions) {
    const T = s.totals;
    const smallSample = (T.clicks ?? 0) < MIN_CLICKS_FOR_CONFIRMED_CTR;
    const sampleNote = smallSample ? ` В выборке всего ${n0(T.clicks)} кликов — для устойчивых выводов о CTR нужно ≥ ${MIN_CLICKS_FOR_CONFIRMED_CTR}.` : '';

    // 1. Показы без кликов
    if (T.clicks !== null && T.queriesWithoutClicks > 0) {
      const share = T.zeroClickImpressions / T.impressions;
      if (share >= 0.3) {
        const conf: Confidence = smallSample ? 'anomaly' : 'confirmed';
        const ex = s.queries.filter((q) => (q.impressions ?? 0) > 0 && !q.clicks).slice(0, 8);
        out.push({
          id: 'zero_click', source: 'search_visibility', workArea: 'Сниппеты и карточки товаров',
          title: 'Значительная часть показов не приносит кликов',
          description: `${n0(T.queriesWithoutClicks)} из ${n0(T.queries)} запросов имели показы, но ни одного клика. На них приходится ${pct(share)} всех показов.${sampleNote}`,
          evidence: [{ label: 'Доля показов без кликов', value: pct(share) }, { label: 'Запросов без кликов', value: n0(T.queriesWithoutClicks) }, { label: 'CTR в целом', value: pct(T.ctr, 2) }],
          affected: T.queriesWithoutClicks, affectedUnit: 'запросов',
          examples: ex.map((q) => ({ label: q.query, url: q.urls[0], value: `${n0(q.impressions)} показов, поз. ${q.position?.toFixed(1) ?? '—'}` })),
          cause: 'Возможные причины: низкие позиции, непривлекательная цена, слабое изображение или название в товарном сниппете. По выгрузке причину однозначно определить нельзя.',
          confidence: conf, priority: priorityFor(share, conf, 3),
          actions: ['Проверить, как выглядят товарные сниппеты по 10–20 запросам из примеров (фото, цена, название, наличие).', 'Сравнить цену с ОК-ценой и предложениями конкурентов в выдаче.', 'Для запросов на позициях хуже 10 — сначала работать над видимостью, а не над сниппетом.'],
          checkCriterion: 'Доля показов без кликов снижается в следующей выгрузке за сопоставимый период и регионы.',
        });
      }
    }

    // 2. Высокие показы — низкий CTR
    if (T.ctr !== null) {
      const imps = s.queries.map((q) => q.impressions ?? 0).filter((v) => v > 0);
      const thr = Math.max(5, median(imps) ?? 0);
      const low = s.queries.filter((q) => (q.impressions ?? 0) >= thr && q.ctr !== null && q.ctr < T.ctr! * 0.5);
      if (low.length) {
        const share = low.reduce((a, q) => a + (q.impressions ?? 0), 0) / T.impressions;
        const conf: Confidence = smallSample ? 'hypothesis' : 'anomaly';
        out.push({
          id: 'high_imp_low_ctr', source: 'search_visibility', workArea: 'Сниппеты и карточки товаров',
          title: 'Запросы с заметными показами и CTR ниже половины среднего',
          description: `${low.length} запросов с показами от ${n0(thr)} имеют CTR ниже ${pct(T.ctr * 0.5, 2)} (половина среднего ${pct(T.ctr, 2)}).${sampleNote}`,
          evidence: [{ label: 'Порог показов', value: `≥ ${n0(thr)}` }, { label: 'Доля показов группы', value: pct(share) }],
          affected: low.length, affectedUnit: 'запросов',
          examples: low.slice(0, 8).map((q) => ({ label: q.query, url: q.urls[0], value: `${n0(q.impressions)} пок., CTR ${pct(q.ctr, 1)}` })),
          cause: 'Низкий CTR сам по себе не доказывает проблему с названием: влияют позиция, цена, фото и конкуренты в выдаче.',
          confidence: conf, priority: priorityFor(share, conf, 2),
          actions: ['Открыть выдачу по запросам из примеров и сравнить свой сниппет с конкурентами.', 'Проверить соответствие названия товара формулировке запроса (бренд, коллекция, размер, цвет).', 'Проверить актуальность цены и наличия в фиде.'],
          checkCriterion: 'CTR группы запросов растёт при сопоставимых показах.',
        });
      }
    }

    // 3. Хороший CTR, мало показов
    if (T.ctr !== null && T.clicks) {
      const imps = s.queries.map((q) => q.impressions ?? 0).filter((v) => v > 0);
      const med = median(imps) ?? 0;
      const lim = Math.max(med, 3);
      const good = s.queries.filter((q) => (q.clicks ?? 0) > 0 && q.ctr !== null && q.ctr >= T.ctr! * 2 && (q.impressions ?? 0) <= lim);
      if (good.length >= 3) {
        const conf: Confidence = 'hypothesis';
        out.push({
          id: 'good_ctr_low_imp', source: 'search_visibility', workArea: 'Расширение видимости',
          title: 'Товары с хорошим откликом, но малым числом показов',
          description: `${good.length} запросов дают CTR вдвое выше среднего при показах не больше ${n0(lim)} (медиана показов на запрос — ${n0(med)}). Это кандидаты на рост видимости.`,
          evidence: [{ label: 'Средний CTR', value: pct(T.ctr, 2) }, { label: 'Медиана показов на запрос', value: n0(med) }],
          affected: good.length, affectedUnit: 'запросов',
          examples: good.slice(0, 8).map((q) => ({ label: q.query, url: q.urls[0], value: `${n0(q.impressions)} пок., ${n0(q.clicks)} кл.` })),
          cause: 'Спрос на товар есть и сниппет работает, но товар редко попадает в показы — возможно, мало релевантных формулировок в названии и характеристиках.',
          confidence: conf, priority: priorityFor(0.3, conf, 2),
          actions: ['Расширить название и характеристики товаров из примеров синонимами и параметрами из запросов.', 'Добавить эти товары в перелинковку с категорий и подборок.', 'Проверить полноту атрибутов в фиде.'],
          checkCriterion: 'Показы по этим товарам растут при сохранении CTR.',
        });
      }
    }

    // 4. Низкие позиции
    if (T.positionWeighted !== null) {
      const deep = s.positionBuckets.filter((b) => b.label === '21–50' || b.label === '50+');
      const deepImp = deep.reduce((a, b) => a + b.impressions, 0);
      const share = deepImp / T.impressions;
      if (share >= 0.25 || T.positionWeighted > 15) {
        const conf: Confidence = 'confirmed';
        const ex = s.queries.filter((q) => (q.position ?? 0) > 20).slice(0, 8);
        out.push({
          id: 'low_position', source: 'search_visibility', workArea: 'Ранжирование товаров',
          title: 'Большая часть показов приходится на низкие позиции',
          description: `${pct(share)} показов получено на позициях ниже 20. Оценка средней позиции, взвешенная по показам, — ${T.positionWeighted.toFixed(1)}.`,
          evidence: [{ label: 'Показы на позициях 21+', value: pct(share) }, { label: 'Позиция (взвеш. по показам)', value: T.positionWeighted.toFixed(1) }, { label: 'Медиана позиций запросов', value: T.positionMedian?.toFixed(1) ?? '—' }],
          affected: deep.reduce((a, b) => a + b.queries, 0), affectedUnit: 'запросов',
          examples: ex.map((q) => ({ label: q.query, url: q.urls[0], value: `поз. ${q.position?.toFixed(1)}` })),
          cause: 'Товарные страницы проигрывают конкурентам по релевантности, полноте данных или коммерческим факторам.',
          confidence: conf, priority: priorityFor(share, conf, 3),
          actions: ['Проверить заполненность характеристик, описаний и изображений товаров из примеров.', 'Проверить корректность фида: цена, наличие, категория, параметры.', 'Усилить товары внутренними ссылками с категорий.'],
          checkCriterion: 'Доля показов на позициях 1–10 растёт в следующей выгрузке.',
        });
      }
    }

    // 5. Концентрация видимости
    if (T.top10PagesShare !== null && T.uniquePages >= 20 && T.top10PagesShare >= 0.5) {
      const conf: Confidence = 'confirmed';
      out.push({
        id: 'concentration', source: 'search_visibility', workArea: 'Ассортимент и категории',
        title: 'Видимость сосредоточена на небольшом числе товаров',
        description: `10 самых заметных страниц из ${n0(T.uniquePages)} собирают ${pct(T.top10PagesShare)} показов (по запросам с одной страницей).`,
        evidence: [{ label: 'Доля ТОП-10 страниц', value: pct(T.top10PagesShare) }, { label: 'Доля ТОП-10% запросов', value: pct(T.top10pctQueryShare) }],
        affected: T.uniquePages - 10, affectedUnit: 'страниц вне ТОП-10',
        examples: s.pages.slice(0, 10).map((p) => ({ label: p.label, url: p.url, value: `${n0(p.impressions)} пок.` })),
        cause: 'Остальной ассортимент слабо представлен в товарной выдаче.',
        confidence: conf, priority: priorityFor(T.top10PagesShare - 0.3, conf, 2),
        actions: ['Проверить, какие категории и коллекции не получают показов.', 'Расширить характеристики и названия у товаров вне ТОП-10.'],
        checkCriterion: 'Доля ТОП-10 страниц снижается при росте общих показов.',
      });
    }

    // 6. Несколько страниц на один запрос
    if (T.multiPageQueries > 0) {
      const share = T.multiPageQueries / T.queries;
      if (share >= 0.03) {
        const conf: Confidence = 'hypothesis';
        out.push({
          id: 'multi_page', source: 'search_visibility', workArea: 'Структура товаров и дубли',
          title: 'По одному запросу показываются несколько страниц сайта',
          description: `${n0(T.multiPageQueries)} запросов (${pct(share)}) показали больше одной страницы. Это может быть нормой (разные размеры), а может указывать на дубли или размытую релевантность.`,
          evidence: [{ label: 'Запросов с 2+ страницами', value: n0(T.multiPageQueries) }],
          affected: T.multiPageQueries, affectedUnit: 'запросов',
          examples: s.queries.filter((q) => q.urls.length > 1).slice(0, 6).map((q) => ({ label: q.query, url: q.urls[0], value: `${q.urls.length} стр.` })),
          cause: 'Варианты одного товара отдельными карточками без явных различий в названии.',
          confidence: conf, priority: priorityFor(share * 3, conf, 1),
          actions: ['Проверить, различаются ли названия и характеристики у страниц из примеров.', 'Убедиться, что варианты товара не дублируют друг друга (canonical, группировка вариантов).'],
          checkCriterion: 'По запросам из примеров показывается одна целевая страница либо явно разные варианты.',
        });
      }
    }

    // 7. Семантика: доля запросов-артикулов
    const sku = s.classes.find((c) => c.key === 'sku');
    if (sku && sku.queries / T.queries >= 0.25) {
      const conf: Confidence = 'anomaly';
      const share = sku.impressions / T.impressions;
      out.push({
        id: 'sku_dominance', source: 'search_visibility', workArea: 'Семантическое ядро',
        title: 'Видимость держится на запросах по артикулам',
        description: `${n0(sku.queries)} из ${n0(T.queries)} запросов — коды и артикулы (${pct(share)} показов). Общих товарных запросов (тип, назначение, параметры) мало.`,
        evidence: s.classes.map((c) => ({ label: c.label, value: `${n0(c.queries)} запр., ${pct(T.impressions ? c.impressions / T.impressions : null)} показов` })),
        affected: sku.queries, affectedUnit: 'запросов',
        examples: s.queries.filter((q) => q.cls === 'generic' || q.cls === 'size').slice(0, 6).map((q) => ({ label: q.query, value: `${n0(q.impressions)} пок.` })),
        cause: 'Названия и характеристики товаров содержат коды, но мало описательных слов, по которым ищут покупатели без знания артикула.',
        confidence: conf, priority: priorityFor(0.35, conf, 2),
        actions: ['Дополнить названия товаров типом, назначением, размером, цветом, материалом.', 'Собрать семантику категорий («керамогранит 60x60 матовый» и т.п.) и сверить с ассортиментом.'],
        checkCriterion: 'Растёт доля показов по общим (не артикульным) запросам.',
      });
    }
  }

  // Рынок
  const mk = m.market;
  if (mk && mk.leaves.length) {
    const leafImp = mk.leaves.reduce((a, c) => a + (c.impressions ?? 0), 0);
    const impShare = (list: typeof mk.leaves) => (leafImp > 0 ? list.reduce((a, c) => a + (c.impressions ?? 0), 0) / leafImp : 0);
    const weak = mk.leaves.filter((c) => c.impressionsIndex !== null && c.impressionsIndex < 0.5);
    if (weak.length) {
      const conf: Confidence = 'confirmed';
      out.push({
        id: 'market_low_presence', source: 'market_benchmark', workArea: 'Ассортимент и категории',
        title: 'Категории с показами ниже медианы рынка',
        description: `В ${weak.length} из ${mk.leaves.length} категорий показы магазина меньше половины рыночной медианы.`,
        evidence: weak.slice(0, 6).map((c) => ({ label: c.leaf, value: `${n0(c.impressions)} vs медиана ${n0(c.mImpressions)}` })),
        affected: weak.length, affectedUnit: 'категорий',
        examples: weak.slice(0, 8).map((c) => ({ label: c.name, value: `индекс ${c.impressionsIndex!.toFixed(2)}` })),
        cause: 'Мало товаров в категории в фиде, слабое заполнение карточек или низкие позиции.',
        confidence: conf, priority: priorityFor(Math.max(weak.length / mk.leaves.length * 0.5, impShare(weak)), conf, 2),
        actions: ['Проверить количество товаров этих категорий в фиде и на сайте.', 'Проверить, правильно ли товары отнесены к категориям Яндекса.', 'Оценить целесообразность расширения ассортимента.'],
        checkCriterion: 'Индекс показов категории к медиане рынка растёт.',
      });
    }
    const lowCtr = mk.leaves.filter((c) => c.ctrIndex !== null && c.ctrIndex < 0.7 && (c.impressions ?? 0) >= 20);
    if (lowCtr.length) {
      const conf: Confidence = (mk.root?.clicks ?? 0) < MIN_CLICKS_FOR_CONFIRMED_CTR ? 'hypothesis' : 'anomaly';
      out.push({
        id: 'market_low_ctr', source: 'market_benchmark', workArea: 'Сниппеты и карточки товаров',
        title: 'CTR ниже рыночной медианы в заметных категориях',
        description: `В ${lowCtr.length} категориях с показами от 20 CTR магазина ниже 70% рыночной медианы.${(mk.root?.clicks ?? 0) < MIN_CLICKS_FOR_CONFIRMED_CTR ? ` Всего кликов в выгрузке — ${n0(mk.root?.clicks)}, вывод предварительный.` : ''}`,
        evidence: lowCtr.slice(0, 6).map((c) => ({ label: c.leaf, value: `${pct(c.ctr, 2)} vs медиана ${pct(c.mCtr, 2)}` })),
        affected: lowCtr.length, affectedUnit: 'категорий',
        examples: lowCtr.slice(0, 8).map((c) => ({ label: c.name, value: `CTR ${pct(c.ctr, 2)}` })),
        cause: 'Цена, фото или позиции хуже, чем у типичного магазина категории.',
        confidence: conf, priority: priorityFor(impShare(lowCtr), conf, 2),
        actions: ['Сравнить цены товаров категории с ОК-ценой.', 'Проверить качество фото и названий в этих категориях.'],
        checkCriterion: 'CTR категории приближается к медиане рынка.',
      });
    }
    const worsePos = mk.leaves.filter((c) => c.positionGap !== null && c.positionGap > 5 && (c.impressions ?? 0) >= 20);
    if (worsePos.length) {
      const conf: Confidence = 'confirmed';
      out.push({
        id: 'market_worse_position', source: 'market_benchmark', workArea: 'Ранжирование товаров',
        title: 'Средняя позиция хуже рыночной медианы',
        description: `В ${worsePos.length} категориях позиция магазина хуже медианы рынка более чем на 5 пунктов.`,
        evidence: worsePos.slice(0, 6).map((c) => ({ label: c.leaf, value: `${c.position?.toFixed(1)} vs ${c.mPosition?.toFixed(1)}` })),
        affected: worsePos.length, affectedUnit: 'категорий',
        examples: worsePos.slice(0, 8).map((c) => ({ label: c.name, value: `+${c.positionGap!.toFixed(1)}` })),
        cause: 'Карточки уступают конкурентам по полноте данных, цене или релевантности.',
        confidence: conf, priority: priorityFor(impShare(worsePos), conf, 3),
        actions: ['Проверить полноту характеристик и описаний товаров категорий.', 'Проверить соответствие названий популярным запросам категории.'],
        checkCriterion: 'Разрыв позиции с медианой рынка сокращается.',
      });
    }
  }

  // Цены
  const p = m.price;
  if (p && p.totals.withRange) {
    if ((p.totals.aboveShare ?? 0) >= 0.15) {
      const conf: Confidence = 'confirmed';
      out.push({
        id: 'price_above', source: 'price_analysis', workArea: 'Цены и коммерческие факторы',
        title: 'Заметная часть товаров дороже рыночного диапазона',
        description: `${n0(p.totals.above)} из ${n0(p.totals.withRange)} товаров (${pct(p.totals.aboveShare)}) дороже верхней границы ОК-цены. Медианное превышение — ${pct(p.totals.medianOverPct)}.`,
        evidence: [{ label: 'Выше рынка', value: n0(p.totals.above) }, { label: 'В рынке', value: n0(p.totals.inMarket) }, { label: 'Ниже рынка', value: n0(p.totals.below) }],
        affected: p.totals.above, affectedUnit: 'товаров',
        examples: p.above.slice(0, 8).map((a) => ({ label: a.name, url: a.url ?? undefined, value: `${n0(a.price)} ₽ при ОК до ${n0(a.to)} ₽ (+${pct(a.overPct, 0)})` })),
        cause: 'Товары без значка «хорошая цена» обычно менее заметны и кликабельны в товарной выдаче.',
        confidence: conf, priority: priorityFor(p.totals.aboveShare!, conf, 2),
        actions: ['Пересмотреть цены у товаров с наибольшим превышением, начиная с тех, что получают показы.', 'Если цену снизить нельзя — усилить ценность карточки (доставка, наличие, гарантия, фото).'],
        checkCriterion: 'Доля товаров «выше рынка» снижается; CTR пересечённых товаров растёт.',
      });
    }
    if (p.totals.withoutBadge > 0 && p.totals.withoutBadge / p.totals.offers >= 0.05) {
      const conf: Confidence = 'anomaly';
      out.push({
        id: 'price_no_badge', source: 'price_analysis', workArea: 'Товарный фид',
        title: 'Часть товаров без оценки цены',
        description: `${n0(p.totals.withoutBadge)} товаров не получили оценку цены от Яндекса.`,
        evidence: [{ label: 'Без значка', value: n0(p.totals.withoutBadge) }], affected: p.totals.withoutBadge, affectedUnit: 'товаров', examples: [],
        cause: 'Возможны неполные данные в фиде или недостаточно похожих предложений на рынке.',
        confidence: conf, priority: priorityFor(p.totals.withoutBadge / p.totals.offers, conf, 1),
        actions: ['Проверить фид по этим товарам: цена, категория, идентификаторы, бренд.'],
        checkCriterion: 'Доля товаров без оценки цены снижается.',
      });
    }
  }

  // Перекрёстные
  const c = m.cross;
  if (c) {
    const noClick = c.matchedOverpriced.filter((x) => x.impressions > 0 && x.clicks === 0);
    if (noClick.length >= 3) {
      const conf: Confidence = 'anomaly';
      out.push({
        id: 'cross_overpriced_no_clicks', source: 'cross', workArea: 'Цены и коммерческие факторы',
        title: 'Товары дороже рынка получают показы, но не клики',
        description: `${noClick.length} товаров одновременно дороже ОК-цены и имеют показы без кликов. Совпадение по URL подтверждено обоими файлами.`,
        evidence: [{ label: 'Совпавших товаров', value: n0(noClick.length) }], affected: noClick.length, affectedUnit: 'товаров',
        examples: noClick.slice(0, 8).map((x) => ({ label: x.name, url: x.url, value: `+${pct(x.overPct, 0)}, ${n0(x.impressions)} пок.` })),
        cause: 'Цена — вероятная, но не единственная причина отсутствия кликов.',
        confidence: conf, priority: priorityFor(0.5, conf, 3),
        actions: ['В первую очередь пересмотреть цены именно этих товаров.', 'После изменения цены сравнить CTR в следующей выгрузке.'],
        checkCriterion: 'Появляются клики по товарам из списка.',
      });
    }
    if (c.slashMismatch) {
      const conf: Confidence = 'hypothesis';
      out.push({
        id: 'url_slash_mismatch', source: 'cross', workArea: 'Товарные URL',
        title: 'Разный формат URL товаров в разных выгрузках',
        description: 'В отчёте видимости адреса товаров без «/» в конце, а в анализе цен — со «/» (или наоборот). Возможны редиректы или дубли адресов между фидом и сайтом.',
        evidence: [{ label: 'Совпало URL после нормализации', value: n0(c.matchedAny) }], affected: c.matchedAny, affectedUnit: 'товаров', examples: [],
        cause: 'В фиде и на сайте используются разные канонические адреса.',
        confidence: conf, priority: priorityFor(0.4, conf, 1),
        actions: ['Проверить, какой вариант адреса отдаёт 200, а какой — редирект.', 'Привести URL в фиде к каноническому адресу страницы.'],
        checkCriterion: 'URL в фиде совпадают с каноническими адресами без редиректов.',
      });
    }
  }

  const order: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  return out.sort((a, b) => order[a.priority] - order[b.priority]);
}

const DEADLINE: Record<Priority, string> = { critical: '1 неделя', high: '2 недели', medium: '1 месяц', low: '2 месяца' };

/** План работ строится только из найденных проблем: нет проблемы — нет задачи. */
export function buildTasks(issues: Issue[]): PlanTask[] {
  return issues.map((i) => ({
    id: `t_${i.id}`,
    issueId: i.id,
    title: `${i.workArea}: ${i.title.charAt(0).toLowerCase()}${i.title.slice(1)}`,
    problem: i.description,
    rationale: i.evidence.map((e) => `${e.label}: ${e.value}`).join('; '),
    scope: `${i.affected.toLocaleString('ru-RU')} ${i.affectedUnit}${i.examples.length ? `; например: ${i.examples.slice(0, 3).map((e) => e.label).join(', ')}` : ''}`,
    actions: i.actions,
    priority: i.priority,
    expected: i.confidence === 'hypothesis' ? 'Подтверждение или опровержение гипотезы; при подтверждении — улучшение показателя.' : 'Улучшение показателя, указанного в критерии проверки. Рост не гарантируется.',
    criterion: i.checkCriterion,
    deadline: DEADLINE[i.priority],
    status: 'new',
  }));
}
