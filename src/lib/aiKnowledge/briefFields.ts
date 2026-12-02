export interface BriefField {
  key: string;
  section: 'identity' | 'company_brand' | 'business' | 'geography' | 'expertise' | 'disambiguation';
  path: string;
  question: string;
  hint: string;
  list?: boolean;
}

export const BRIEF_VERSION = 'SEO_KNOWLEDGE_BRIEF_V1';
export const BRIEF_FIELDS: BriefField[] = [
  { key: 'official_name', section: 'identity', path: 'official_name', question: 'Полное официальное название компании', hint: 'Как в документах и на сайте.' },
  { key: 'brand_name', section: 'identity', path: 'brand_name', question: 'Название бренда', hint: 'Название, известное клиентам.' },
  { key: 'alt_names', section: 'identity', path: 'alt_names', question: 'Другие названия и сокращения', hint: 'Каждое название с новой строки.', list: true },
  { key: 'en_variants', section: 'identity', path: 'en_variants', question: 'Название на английском', hint: 'Каждый вариант с новой строки.', list: true },
  { key: 'entity_type', section: 'identity', path: 'entity_type', question: 'Тип организации', hint: 'Например: производитель, агентство, магазин, клиника.' },
  { key: 'industry', section: 'identity', path: 'industry', question: 'Отрасль', hint: 'В какой сфере работает компания?' },
  { key: 'history', section: 'company_brand', path: 'history', question: 'История компании', hint: 'Год основания, основные этапы. Не добавляйте неподтверждённые даты.' },
  { key: 'brand_info', section: 'company_brand', path: 'brand_info', question: 'Описание бренда', hint: 'Что означает бренд, какие направления объединяет?' },
  { key: 'legal_entity', section: 'company_brand', path: 'legal_entity', question: 'Юридическое лицо', hint: 'Полное наименование. В ссылке можно указать страницу реквизитов.' },
  { key: 'manufacturer', section: 'company_brand', path: 'manufacturer', question: 'Кто производитель?', hint: 'Только если применимо; не путайте с продавцом.' },
  { key: 'brand_owner', section: 'company_brand', path: 'brand_owner', question: 'Кто владелец бренда?', hint: 'Укажите организацию, если известно.' },
  { key: 'distributor', section: 'company_brand', path: 'distributor', question: 'Кто продавец или дистрибьютор?', hint: 'Укажите организацию, если применимо.' },
  { key: 'activity_areas', section: 'company_brand', path: 'activity_areas', question: 'Основные направления деятельности', hint: 'Одно направление на строку.', list: true },
  { key: 'positioning', section: 'company_brand', path: 'positioning', question: 'Позиционирование', hint: 'Чем компания отличается на рынке? Без обещаний и превосходных степеней без доказательств.' },
  { key: 'description', section: 'business', path: 'detailed_description', question: 'Подробное описание деятельности', hint: 'Что делает компания, для кого и как работает?' },
  { key: 'specialization', section: 'business', path: 'specialization', question: 'Специализация', hint: 'На каких задачах или видах продукции специализируетесь?' },
  { key: 'audience', section: 'business', path: 'target_audience', question: 'Целевая аудитория', hint: 'Кто ваши клиенты?' },
  { key: 'segments', section: 'business', path: 'client_segments', question: 'Сегменты клиентов', hint: 'Один сегмент на строку.', list: true },
  { key: 'advantages', section: 'business', path: 'advantages', question: 'Преимущества', hint: 'Одно преимущество на строку. Укажите источник подтверждения.', list: true },
  { key: 'unique', section: 'business', path: 'unique_features', question: 'Особенности компании', hint: 'Конкретные отличия, а не рекламные лозунги. Одно на строку.', list: true },
  { key: 'country', section: 'geography', path: 'country', question: 'Страна', hint: 'Основная страна деятельности.' },
  { key: 'cities', section: 'geography', path: 'cities', question: 'Города присутствия', hint: 'Один город на строку.', list: true },
  { key: 'regions', section: 'geography', path: 'presence_regions', question: 'Регионы присутствия', hint: 'Один регион на строку.', list: true },
  { key: 'offices', section: 'geography', path: 'offices', question: 'Офисы и адреса', hint: 'Один адрес на строку. Только публичные адреса.', list: true },
  { key: 'branches', section: 'geography', path: 'branches', question: 'Филиалы', hint: 'Один филиал на строку.', list: true },
  { key: 'delivery', section: 'geography', path: 'delivery_terms', question: 'Условия доставки', hint: 'География, ограничения и актуальные условия.' },
  { key: 'territory', section: 'geography', path: 'service_territory', question: 'Территория обслуживания', hint: 'Где доступны услуги, включая дистанционную работу?' },
  { key: 'certificates', section: 'expertise', path: 'certificates', question: 'Сертификаты', hint: 'Название и номер, по одному на строку. Ссылка на документ в соседнем столбце.', list: true },
  { key: 'licenses', section: 'expertise', path: 'licenses', question: 'Лицензии', hint: 'Название, номер и срок действия, по одной на строку.', list: true },
  { key: 'awards', section: 'expertise', path: 'awards', question: 'Награды', hint: 'Название, организатор, год, по одной на строку.', list: true },
  { key: 'publications', section: 'expertise', path: 'publications', question: 'Публикации', hint: 'Название и дата, по одной на строку.', list: true },
  { key: 'research', section: 'expertise', path: 'research', question: 'Исследования', hint: 'Название и дата, по одному на строку.', list: true },
  { key: 'events', section: 'expertise', path: 'events', question: 'Профессиональные мероприятия', hint: 'Участие, роль, дата; одно мероприятие на строку.', list: true },
  { key: 'similar', section: 'disambiguation', path: 'similar_names', question: 'С кем компанию могут перепутать?', hint: 'Одна организация или похожее название на строку.', list: true },
  { key: 'differences', section: 'disambiguation', path: 'distinguishing_features', question: 'Как отличить вашу компанию от одноимённых?', hint: 'Домен, город, специализация. По одному признаку на строку.', list: true },
  { key: 'guidelines', section: 'disambiguation', path: 'identification_guidelines', question: 'Что важно не перепутать в описании компании?', hint: 'Типичные ошибки в названиях, товарах, географии.' },
];