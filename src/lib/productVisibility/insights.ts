// Пояснения и анализ для клиента по каждой вкладке отчёта. Только из посчитанных цифр — без выдумок.
import type { Study } from './store';
import { CONFIDENCE_LABELS, PRIORITY_LABELS, TASK_STATUS_LABELS } from './types';

export type InsightTab = 'summary' | 'quality' | 'issues' | 'queries' | 'classes' | 'pages' | 'prices' | 'market' | 'plan';
export interface TabInsight { read: string; findings: string[] }

const p = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? 'нет данных' : `${(v * 100).toFixed(d).replace('.', ',')}%`);
const n = (v: number | null | undefined) => (v === null || v === undefined ? 'нет данных' : Math.round(v).toLocaleString('ru-RU'));
const short = (u?: string | null) => (u ? u.replace(/^https?:\/\/[^/]+/, '') || '/' : '—');

export function buildTabInsights(s: Study): Record<InsightTab, TabInsight> {
  const m = s.metrics, sr = m?.search, pr = m?.price, mk = m?.market;
  const out = {} as Record<InsightTab, TabInsight>;
  const t = sr?.totals;
  const sum: string[] = [];
  if (t) {
    sum.push(`За период товары показывались ${n(t.impressions)} раз и получили ${n(t.clicks)} кликов — CTR ${p(t.ctr, 2)}.`);
    if (t.impressions) sum.push(`${p(t.zeroClickImpressions / t.impressions)} показов не принесли ни одного перехода (${n(t.queriesWithoutClicks)} запросов из ${n(t.queries)}). Это главный резерв: спрос уже есть, но выдача не убеждает покупателя.`);
    if (t.positionWeighted !== null) sum.push(`Средняя позиция с учётом показов ≈ ${t.positionWeighted.toFixed(1).replace('.', ',')}. ${t.positionWeighted > 10 ? 'Большая часть показов приходится на позиции за пределами первой десятки, где кликают редко.' : 'Товары в основном в первой десятке — упор на привлекательность карточки и цены.'}`);
    if ((t.clicks ?? 0) < 100) sum.push('Кликов меньше 100 — выводы о CTR предварительные, их стоит подтвердить замером за более длинный период.');
  }
  if (pr) sum.push(`${n(pr.totals.above)} из ${n(pr.totals.offers)} товаров (${p(pr.totals.aboveShare)}) дороже рыночного диапазона Яндекса — такие товары реже получают значок цены и клики.`);
  out.summary = { read: 'Сверху — цифры из выгрузки (синие), ниже — наши расчёты формулами, внизу — выводы. Цифры можно перепроверить прямо в ячейках.', findings: sum };

  out.quality = { read: 'Прежде чем делать выводы, проверяем, полные ли данные. Зелёный — проверка пройдена, коричневый — есть ограничение, красный — вывод по этой части сделать нельзя.',
    findings: [
      `Загружено выгрузок: ${s.sources.length} из 3.`,
      t && (t.clicks ?? 0) < 100 ? 'Главное ограничение — малый объём кликов: часть проблем помечена как гипотезы, а не факты.' : 'Объём данных достаточен для основных выводов.',
      'Отсутствующие показатели в отчёте обозначены «нет данных» и не заменяются нулём.',
    ] };

  const iss = s.issues;
  const conf = iss.filter((i) => i.confidence === 'confirmed');
  out.issues = { read: 'Каждая строка — найденная проблема или точка роста. «Достоверность» показывает, насколько вывод доказан цифрами; приоритет — насколько срочно браться.',
    findings: iss.length ? [
      `Найдено ${iss.length}: подтверждённых ${conf.length}, аномалий ${iss.filter((i) => i.confidence === 'anomaly').length}, гипотез ${iss.filter((i) => i.confidence === 'hypothesis').length}.`,
      ...iss.filter((i) => i.priority === 'critical' || i.priority === 'high').slice(0, 3).map((i) => `${PRIORITY_LABELS[i.priority]} приоритет: «${i.title}» (${CONFIDENCE_LABELS[i.confidence].toLowerCase()}, затронуто ${i.affected} ${i.affectedUnit}).`),
      'Гипотезы не берутся в работу вслепую: сначала их проверяют по критерию из последнего столбца.',
    ] : ['Существенных проблем по загруженным данным не найдено.'] };

  if (sr && t) {
    const top = sr.queries.slice(0, 3).map((q) => `«${q.query}» (${n(q.impressions)} показов, ${n(q.clicks)} кликов)`);
    const zero = sr.queries.filter((q) => (q.impressions ?? 0) > 0 && !q.clicks).slice(0, 3).map((q) => `«${q.query}»`);
    out.queries = { read: 'Все поисковые запросы, по которым показывались товары. Отсортировано по показам. Фильтр «Комментарий = Показы без кликов» покажет запросы, где покупатели видят товар, но не переходят.',
      findings: [
        top.length ? `Больше всего показов: ${top.join('; ')}.` : '',
        zero.length ? `Крупнейшие запросы без кликов: ${zero.join(', ')} — проверить фото, название, цену и наличие в карточках.` : '',
        t.top10pctQueryShare !== null ? `10% самых частых запросов дают ${p(t.top10pctQueryShare)} всех показов — работу начинаем с них.` : '',
        t.multiPageQueries ? `В ${n(t.multiPageQueries)} запросах показано несколько страниц сайта — страницы могут конкурировать между собой.` : '',
      ].filter(Boolean) };
    const cls = sr.classes.filter((c) => c.queries > 0).sort((a, b) => b.impressions - a.impressions);
    const b = sr.positionBuckets, far = b.filter((x) => ['11–20', '21–50', '50+'].includes(x.label)).reduce((a, x) => a + x.impressions, 0);
    out.classes = { read: 'Запросы разделены по типу (артикул, коммерческий, с размерами, название/бренд) и по диапазону позиции. Так видно, где товары находят и где теряются.',
      findings: [
        cls[0] ? `Основной тип спроса — «${cls[0].label}»: ${n(cls[0].impressions)} показов, CTR ${p(cls[0].ctr, 2)}.` : '',
        t.impressions ? `${p(far / t.impressions)} показов — на позициях ниже 10-й. Подъём этих товаров в первую десятку даст больше кликов без роста спроса.` : '',
      ].filter(Boolean) };
    const g = sr.groups[0], best = [...sr.pages].sort((a, b) => b.clicks - a.clicks)[0];
    out.pages = { read: 'Слева — разделы сайта (группы адресов), справа — отдельные страницы. Звёздочка: учтены только запросы, где Яндекс показал одну страницу.',
      findings: [
        `В выдаче участвует ${n(t.uniquePages)} страниц, клики получают ${n(t.pagesWithClicks)}.`,
        g ? `Больше всего показов у раздела ${g.key}: ${n(g.impressions)} показов, CTR ${p(g.ctr, 2)}.` : '',
        best && best.clicks ? `Лучшая страница по кликам — ${short(best.url)} (${n(best.clicks)}). Её оформление стоит взять за образец.` : '',
      ].filter(Boolean) };
  }
  if (pr) {
    const top = pr.above.slice(0, 3).map((a) => `«${a.name}» (+${p(a.overPct, 0)})`);
    const grp = [...pr.groups].filter((x) => x.total >= 5).sort((a, b) => b.aboveShare - a.aboveShare)[0];
    out.prices = { read: 'Товары, цена которых выше рыночного (ОК) диапазона Яндекса. Столбец «Превышение» — на сколько процентов цена выше верхней границы.',
      findings: [
        `Типичный «дорогой» товар выше рынка на ${p(pr.totals.medianOverPct, 0)}.`,
        top.length ? `Наибольшее превышение: ${top.join(', ')}.` : '',
        grp ? `Больше всего дорогих товаров в разделе ${grp.key}: ${p(grp.aboveShare, 0)} ассортимента.` : '',
        m?.cross?.matchedOverpriced.length ? `${m.cross.matchedOverpriced.length} дорогих товаров уже получают показы в поиске — для них снижение цены или акция быстрее всего скажется на кликах.` : '',
      ].filter(Boolean) };
  }
  if (mk) {
    const leaves = mk.leaves.filter((c) => c.impressionsIndex !== null);
    const weak = [...leaves].sort((a, b) => a.impressionsIndex! - b.impressionsIndex!).slice(0, 3);
    const strong = [...leaves].sort((a, b) => b.impressionsIndex! - a.impressionsIndex!)[0];
    out.market = { read: 'Сравнение с типичным магазином в каждой категории. Индекс показов 1 — как у медианного конкурента, меньше 1 — магазин виден хуже. Разрыв позиции больше нуля — товары стоят ниже конкурентов.',
      findings: [
        mk.root?.impressionsIndex != null ? `В целом магазин получает ${mk.root.impressionsIndex.toFixed(2).replace('.', ',')} от показов типичного конкурента.` : '',
        weak.length ? `Слабее всего: ${weak.map((c) => `${c.leaf} (индекс ${c.impressionsIndex!.toFixed(2).replace('.', ',')})`).join(', ')} — проверить полноту ассортимента и фида.` : '',
        strong ? `Сильнее всего: ${strong.leaf} (индекс ${strong.impressionsIndex!.toFixed(2).replace('.', ',')}).` : '',
      ].filter(Boolean) };
  }
  const tk = s.tasks;
  out.plan = { read: 'План составлен только из найденных проблем, по порядку приоритета. Колонка «Как измерим» — по какому показателю через месяц проверим результат.',
    findings: tk.length ? [
      `Задач: ${tk.length}, из них критических и высоких — ${tk.filter((x) => x.priority === 'critical' || x.priority === 'high').length}.`,
      `Начинаем с: «${tk[0].title}».`,
      `Статус: ${Object.entries(TASK_STATUS_LABELS).map(([k, l]) => [l, tk.filter((x) => x.status === k).length] as const).filter(([, c]) => c).map(([l, c]) => `${l.toLowerCase()} — ${c}`).join(', ')}.`,
      'Повторную выгрузку за тот же период длины и регионы делаем через 4–6 недель — тогда сравнение будет корректным.',
    ] : ['Задач нет — проблем не найдено.'] };
  return out;
}
