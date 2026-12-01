import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Plus, Save, Trash2 } from 'lucide-react';
import {
  ENTITY_ROLE_LABELS,
  type EntityRole,
  type KnowledgeEntityRow,
  type KnowledgeProfileRow,
} from '@/lib/aiKnowledge/types';

interface Props {
  profile: KnowledgeProfileRow;
  entities: KnowledgeEntityRow[];
  saving: boolean;
  onSaveSections: (
    patch: Pick<
      KnowledgeProfileRow,
      'identity' | 'company_brand' | 'business' | 'geography' | 'expertise'
    >,
  ) => Promise<void>;
  onAddEntity: (ent: { role: EntityRole; official_name: string; brand_name: string; official_url: string; description: string }) => Promise<void>;
  onDeleteEntity: (id: string) => Promise<void>;
}

const joinLines = (arr: string[]) => arr.join(', ');
const splitComma = (val: string) =>
  val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
const splitNewline = (val: string) =>
  val
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

export function CompanyBrandTab({
  profile,
  entities,
  saving,
  onSaveSections,
  onAddEntity,
  onDeleteEntity,
}: Props) {
  const [identity, setIdentity] = useState(profile.identity);
  const [cb, setCb] = useState(profile.company_brand);
  const [biz, setBiz] = useState(profile.business);
  const [geo, setGeo] = useState(profile.geography);
  const [exp, setExp] = useState(profile.expertise);

  const [newSocial, setNewSocial] = useState({ platform: '', url: '' });
  const [newPerson, setNewPerson] = useState({ group: 'leaders' as 'leaders' | 'experts', name: '', role: '', experience: '', source_url: '' });
  const [newEnt, setNewEnt] = useState({ role: 'brand' as EntityRole, official_name: '', brand_name: '', official_url: '', description: '' });

  const handleSave = () =>
    onSaveSections({ identity, company_brand: cb, business: biz, geography: geo, expertise: exp });

  const addSocial = () => {
    if (!newSocial.url.trim()) return;
    setIdentity({ ...identity, social_links: [...identity.social_links, { ...newSocial }] });
    setNewSocial({ platform: '', url: '' });
  };

  const addPerson = () => {
    if (!newPerson.name.trim()) return;
    const entry = {
      name: newPerson.name.trim(),
      role: newPerson.role.trim(),
      experience: newPerson.experience.trim(),
      source_url: newPerson.source_url.trim(),
    };
    if (newPerson.group === 'leaders') setExp({ ...exp, leaders: [...exp.leaders, entry] });
    else setExp({ ...exp, experts: [...exp.experts, entry] });
    setNewPerson({ group: newPerson.group, name: '', role: '', experience: '', source_url: '' });
  };

  const handleAddEnt = async () => {
    if (!newEnt.official_name.trim()) return;
    await onAddEntity(newEnt);
    setNewEnt({ role: 'brand', official_name: '', brand_name: '', official_url: '', description: '' });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          <Save className="w-4 h-4 mr-1.5" /> {saving ? 'Сохранение...' : 'Сохранить изменения'}
        </Button>
      </div>

      <Card className="p-5 space-y-4">
        <h3 className="text-sm font-semibold">3.1. Идентификация сущности (Entity Identity)</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-muted-foreground">Официальное название компании</label>
            <Input value={identity.official_name} onChange={(e) => setIdentity({ ...identity, official_name: e.target.value })} placeholder="ООО «Название»" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Название бренда</label>
            <Input value={identity.brand_name} onChange={(e) => setIdentity({ ...identity, brand_name: e.target.value })} placeholder="Brand Name" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Альтернативные названия (через запятую)</label>
            <Input value={joinLines(identity.alt_names)} onChange={(e) => setIdentity({ ...identity, alt_names: splitComma(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Транслитерация</label>
            <Input value={identity.transliteration} onChange={(e) => setIdentity({ ...identity, transliteration: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Варианты написания на русском (через запятую)</label>
            <Input value={joinLines(identity.ru_variants)} onChange={(e) => setIdentity({ ...identity, ru_variants: splitComma(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Варианты написания на английском (через запятую)</label>
            <Input value={joinLines(identity.en_variants)} onChange={(e) => setIdentity({ ...identity, en_variants: splitComma(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Тип организации / сущности (Schema.org)</label>
            <Input value={identity.entity_type} onChange={(e) => setIdentity({ ...identity, entity_type: e.target.value })} placeholder="Organization / LocalBusiness / Corporation" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Основная отрасль</label>
            <Input value={identity.industry} onChange={(e) => setIdentity({ ...identity, industry: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">География деятельности</label>
            <Input value={identity.geography} onChange={(e) => setIdentity({ ...identity, geography: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Официальный сайт</label>
            <Input value={identity.official_site} onChange={(e) => setIdentity({ ...identity, official_site: e.target.value })} placeholder="https://example.ru" />
          </div>
        </div>
        <div className="space-y-2 pt-2 border-t border-border">
          <div className="text-xs font-medium text-muted-foreground">Социальные сети</div>
          {identity.social_links.map((s, idx) => (
            <div key={idx} className="flex items-center gap-2 text-xs">
              <Badge variant="outline">{s.platform || 'Сеть'}</Badge>
              <span className="truncate flex-1 text-muted-foreground">{s.url}</span>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setIdentity({ ...identity, social_links: identity.social_links.filter((_, i) => i !== idx) })}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Input placeholder="Площадка (VK, Telegram...)" value={newSocial.platform} onChange={(e) => setNewSocial({ ...newSocial, platform: e.target.value })} />
            <Input placeholder="https://..." value={newSocial.url} onChange={(e) => setNewSocial({ ...newSocial, url: e.target.value })} />
            <Button variant="outline" size="sm" onClick={addSocial}><Plus className="w-3.5 h-3.5 mr-1" /> Добавить соцсеть</Button>
          </div>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold">3.2. Компания и бренд (строгое разделение ролей)</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Не смешивайте юридическое лицо, производителя, владельца бренда и продавца — это могут быть разные организации.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {([
            ['legal_entity', 'Юридическое лицо'],
            ['manufacturer', 'Производитель'],
            ['brand_owner', 'Владелец бренда'],
            ['distributor', 'Дистрибьютор / продавец'],
          ] as const).map(([key, label]) => (
            <div key={key} className="p-3 rounded-lg border border-border bg-secondary/20 space-y-2">
              <div className="text-xs font-semibold text-foreground">{label}</div>
              <Input placeholder="Название организации" value={cb[key].name} onChange={(e) => setCb({ ...cb, [key]: { ...cb[key], name: e.target.value } })} />
              <Input placeholder="ИНН / ОГРН / площадка / пояснение" value={cb[key].details} onChange={(e) => setCb({ ...cb, [key]: { ...cb[key], details: e.target.value } })} />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-muted-foreground">История компании</label>
            <Textarea rows={3} value={cb.history} onChange={(e) => setCb({ ...cb, history: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Информация о бренде и позиционирование</label>
            <Textarea rows={3} value={cb.brand_info} onChange={(e) => setCb({ ...cb, brand_info: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Позиционирование</label>
            <Input value={cb.positioning} onChange={(e) => setCb({ ...cb, positioning: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Основные направления (через запятую)</label>
            <Input value={joinLines(cb.activity_areas)} onChange={(e) => setCb({ ...cb, activity_areas: splitComma(e.target.value) })} />
          </div>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <h3 className="text-sm font-semibold">Связанные сущности и дополнительные бренды ({entities.length})</h3>
        {entities.map((ent) => (
          <div key={ent.id} className="flex items-start justify-between gap-2 p-3 rounded-lg border border-border bg-secondary/20 text-xs">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Badge variant="outline">{ENTITY_ROLE_LABELS[ent.role]}</Badge>
                <span className="font-semibold text-foreground">{ent.official_name}</span>
                {ent.brand_name && <span className="text-muted-foreground">({ent.brand_name})</span>}
              </div>
              {ent.description && <p className="text-muted-foreground">{ent.description}</p>}
              {ent.official_url && <div className="text-primary">{ent.official_url}</div>}
            </div>
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onDeleteEntity(ent.id)}>
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        ))}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-xs"
            value={newEnt.role}
            onChange={(e) => setNewEnt({ ...newEnt, role: e.target.value as EntityRole })}
          >
            {(Object.keys(ENTITY_ROLE_LABELS) as EntityRole[]).map((r) => (
              <option key={r} value={r}>{ENTITY_ROLE_LABELS[r]}</option>
            ))}
          </select>
          <Input placeholder="Официальное название" value={newEnt.official_name} onChange={(e) => setNewEnt({ ...newEnt, official_name: e.target.value })} />
          <Input placeholder="Бренд (если есть)" value={newEnt.brand_name} onChange={(e) => setNewEnt({ ...newEnt, brand_name: e.target.value })} />
          <Input placeholder="https://..." value={newEnt.official_url} onChange={(e) => setNewEnt({ ...newEnt, official_url: e.target.value })} />
          <Button variant="outline" onClick={handleAddEnt}><Plus className="w-3.5 h-3.5 mr-1" /> Добавить</Button>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <h3 className="text-sm font-semibold">3.3. Описание бизнеса и 3.5. География</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="md:col-span-2">
            <label className="text-xs text-muted-foreground">Подробное описание деятельности</label>
            <Textarea rows={3} value={biz.detailed_description} onChange={(e) => setBiz({ ...biz, detailed_description: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Специализация</label>
            <Input value={biz.specialization} onChange={(e) => setBiz({ ...biz, specialization: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Целевая аудитория</label>
            <Input value={biz.target_audience} onChange={(e) => setBiz({ ...biz, target_audience: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Клиентские сегменты (через запятую)</label>
            <Input value={joinLines(biz.client_segments)} onChange={(e) => setBiz({ ...biz, client_segments: splitComma(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Регионы обслуживания (через запятую)</label>
            <Input value={joinLines(biz.service_regions)} onChange={(e) => setBiz({ ...biz, service_regions: splitComma(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Преимущества (по одному в строке)</label>
            <Textarea rows={2} value={biz.advantages.join('\n')} onChange={(e) => setBiz({ ...biz, advantages: splitNewline(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Уникальные особенности (по одной в строке)</label>
            <Textarea rows={2} value={biz.unique_features.join('\n')} onChange={(e) => setBiz({ ...biz, unique_features: splitNewline(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Страна</label>
            <Input value={geo.country} onChange={(e) => setGeo({ ...geo, country: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Города (через запятую)</label>
            <Input value={joinLines(geo.cities)} onChange={(e) => setGeo({ ...geo, cities: splitComma(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Регионы присутствия (через запятую)</label>
            <Input value={joinLines(geo.presence_regions)} onChange={(e) => setGeo({ ...geo, presence_regions: splitComma(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Филиалы и представительства (через запятую)</label>
            <Input value={joinLines(geo.branches)} onChange={(e) => setGeo({ ...geo, branches: splitComma(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Условия доставки</label>
            <Input value={geo.delivery_terms} onChange={(e) => setGeo({ ...geo, delivery_terms: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Территория оказания услуг</label>
            <Input value={geo.service_territory} onChange={(e) => setGeo({ ...geo, service_territory: e.target.value })} />
          </div>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold">3.6. Экспертиза и подтверждения (Expertise & Authority)</h3>
          <p className="text-xs text-muted-foreground">Указывайте только реальных сотрудников, сертификаты, лицензии и публикации со ссылками на подтверждение.</p>
        </div>
        <div className="space-y-2">
          {([...exp.leaders.map((p, i) => ({ ...p, group: 'leaders' as const, idx: i })), ...exp.experts.map((p, i) => ({ ...p, group: 'experts' as const, idx: i }))]).map((p, key) => (
            <div key={key} className="flex items-center justify-between gap-2 p-2.5 rounded border border-border text-xs">
              <div>
                <Badge variant="outline" className="mr-2">{p.group === 'leaders' ? 'Руководитель' : 'Эксперт'}</Badge>
                <span className="font-medium">{p.name}</span>
                {p.role && <span className="text-muted-foreground"> — {p.role}</span>}
                {p.experience && <span className="text-muted-foreground"> ({p.experience})</span>}
              </div>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() =>
                  p.group === 'leaders'
                    ? setExp({ ...exp, leaders: exp.leaders.filter((_, i) => i !== p.idx) })
                    : setExp({ ...exp, experts: exp.experts.filter((_, i) => i !== p.idx) })
                }
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
            <select
              className="h-10 rounded-md border border-input bg-background px-2 text-xs"
              value={newPerson.group}
              onChange={(e) => setNewPerson({ ...newPerson, group: e.target.value as 'leaders' | 'experts' })}
            >
              <option value="leaders">Руководитель</option>
              <option value="experts">Эксперт</option>
            </select>
            <Input placeholder="ФИО" value={newPerson.name} onChange={(e) => setNewPerson({ ...newPerson, name: e.target.value })} />
            <Input placeholder="Должность" value={newPerson.role} onChange={(e) => setNewPerson({ ...newPerson, role: e.target.value })} />
            <Input placeholder="Опыт" value={newPerson.experience} onChange={(e) => setNewPerson({ ...newPerson, experience: e.target.value })} />
            <Input placeholder="URL источника" value={newPerson.source_url} onChange={(e) => setNewPerson({ ...newPerson, source_url: e.target.value })} />
            <Button variant="outline" onClick={addPerson}><Plus className="w-3.5 h-3.5 mr-1" /> Добавить</Button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-xs text-muted-foreground">Сертификаты (по одному в строке)</label>
            <Textarea rows={2} value={exp.certificates.join('\n')} onChange={(e) => setExp({ ...exp, certificates: splitNewline(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Лицензии (по одной в строке)</label>
            <Textarea rows={2} value={exp.licenses.join('\n')} onChange={(e) => setExp({ ...exp, licenses: splitNewline(e.target.value) })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Награды и публикации (по одной в строке)</label>
            <Textarea rows={2} value={exp.publications.join('\n')} onChange={(e) => setExp({ ...exp, publications: splitNewline(e.target.value) })} />
          </div>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          <Save className="w-4 h-4 mr-1.5" /> {saving ? 'Сохранение...' : 'Сохранить изменения'}
        </Button>
      </div>
    </div>
  );
}