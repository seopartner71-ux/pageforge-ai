import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { FolderTree, Package, Plus, Trash2, Wrench } from 'lucide-react';
import { buildCatalogTree, type CatalogNode } from '@/lib/aiKnowledge/generators';
import type { KnowledgeCatalogItemRow } from '@/lib/aiKnowledge/types';

export type CatalogKind = 'product' | 'service';

interface Props {
  products: KnowledgeCatalogItemRow[];
  services: KnowledgeCatalogItemRow[];
  onAddItem: (
    kind: CatalogKind,
    item: {
      parent_id: string | null;
      is_category: boolean;
      name: string;
      description: string;
      tech_params: string;
      purpose: string;
      price_text: string;
      page_url: string;
      specs: Array<{ key: string; value: string }>;
    },
  ) => Promise<void>;
  onDeleteItem: (kind: CatalogKind, id: string) => Promise<void>;
}

export function CatalogTab({ products, services, onAddItem, onDeleteItem }: Props) {
  const [kind, setKind] = useState<CatalogKind>('product');
  const [isCategory, setIsCategory] = useState(false);
  const [parentId, setParentId] = useState<string>('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [techParams, setTechParams] = useState('');
  const [purpose, setPurpose] = useState('');
  const [priceText, setPriceText] = useState('');
  const [pageUrl, setPageUrl] = useState('');
  const [specsText, setSpecsText] = useState('');

  const items = kind === 'product' ? products : services;
  const categories = items.filter((i) => i.is_category);
  const tree = buildCatalogTree(items);

  const handleSubmit = async () => {
    if (!name.trim()) return;
    const specs = specsText
      .split('\n')
      .map((line) => {
        const idx = line.indexOf(':');
        if (idx === -1) return null;
        return { key: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
      })
      .filter((x): x is { key: string; value: string } => Boolean(x && x.key && x.value));

    await onAddItem(kind, {
      parent_id: parentId || null,
      is_category: isCategory,
      name: name.trim(),
      description: description.trim(),
      tech_params: techParams.trim(),
      purpose: purpose.trim(),
      price_text: priceText.trim(),
      page_url: pageUrl.trim(),
      specs,
    });
    setName('');
    setDescription('');
    setTechParams('');
    setPurpose('');
    setPriceText('');
    setPageUrl('');
    setSpecsText('');
  };

  const renderNodes = (nodes: CatalogNode[], depth = 0) =>
    nodes.map(({ item, children }) => (
      <div key={item.id} style={{ marginLeft: depth * 20 }} className="space-y-2">
        <div className="p-3 rounded-lg border border-border bg-secondary/20 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={item.is_category ? 'default' : 'outline'} className="text-[11px]">
                {item.is_category ? 'Категория' : kind === 'product' ? 'Продукт' : 'Услуга'}
              </Badge>
              <span className="text-sm font-medium text-foreground">{item.name}</span>
              {item.price_text && <span className="text-xs text-primary font-medium">{item.price_text}</span>}
            </div>
            {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
              {item.purpose && <span>Назначение: {item.purpose}</span>}
              {item.tech_params && <span>Параметры: {item.tech_params}</span>}
              {item.page_url && (
                <a href={item.page_url} target="_blank" rel="noreferrer" className="text-primary hover:underline truncate max-w-xs">
                  {item.page_url}
                </a>
              )}
            </div>
            {item.specs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {item.specs.map((sp, idx) => (
                  <span key={idx} className="text-[11px] px-2 py-0.5 rounded bg-muted text-muted-foreground">
                    {sp.key}: {sp.value}
                  </span>
                ))}
              </div>
            )}
          </div>
          <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => onDeleteItem(kind, item.id)}>
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
        {children.length > 0 && renderNodes(children, depth + 1)}
      </div>
    ));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button variant={kind === 'product' ? 'default' : 'outline'} size="sm" onClick={() => { setKind('product'); setParentId(''); }}>
          <Package className="w-4 h-4 mr-1.5" /> Продукты ({products.length})
        </Button>
        <Button variant={kind === 'service' ? 'default' : 'outline'} size="sm" onClick={() => { setKind('service'); setParentId(''); }}>
          <Wrench className="w-4 h-4 mr-1.5" /> Услуги ({services.length})
        </Button>
      </div>

      <Card className="p-5 space-y-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <FolderTree className="w-4 h-4 text-primary" />
          Добавить {isCategory ? 'категорию' : kind === 'product' ? 'продукт' : 'услугу'}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="flex items-center gap-2">
            <input
              id="is-cat-toggle"
              type="checkbox"
              checked={isCategory}
              onChange={(e) => setIsCategory(e.target.checked)}
              className="rounded border-input"
            />
            <label htmlFor="is-cat-toggle" className="text-xs text-foreground cursor-pointer">
              Это категория (может содержать вложенные позиции)
            </label>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Родительская категория</label>
            <select
              className="w-full h-10 rounded-md border border-input bg-background px-3 text-xs"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
            >
              <option value="">Корневой уровень</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Название *</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Название категории или позиции" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">URL страницы на сайте</label>
            <Input value={pageUrl} onChange={(e) => setPageUrl(e.target.value)} placeholder="https://example.ru/catalog/..." />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Назначение</label>
            <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Цена (если актуальна)</label>
            <Input value={priceText} onChange={(e) => setPriceText(e.target.value)} placeholder="от 15 000 ₽" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Описание</label>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Технические параметры</label>
            <Textarea rows={2} value={techParams} onChange={(e) => setTechParams(e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Характеристики (по строке «Ключ: Значение»)</label>
            <Textarea rows={2} value={specsText} onChange={(e) => setSpecsText(e.target.value)} placeholder={'Мощность: 15 кВт\nГарантия: 24 мес.'} />
          </div>
        </div>
        <Button size="sm" onClick={handleSubmit} disabled={!name.trim()}>
          <Plus className="w-3.5 h-3.5 mr-1.5" /> Добавить в каталог
        </Button>
      </Card>

      <Card className="p-5 space-y-3">
        <h3 className="text-sm font-semibold">
          Структура: {kind === 'product' ? 'Продукты' : 'Услуги'} ({items.length})
        </h3>
        {tree.length === 0 ? (
          <div className="text-xs text-muted-foreground text-center py-6 border border-dashed border-border rounded-lg">
            Пока нет записей. Сначала можно создать категории, а затем добавить вложенные позиции.
          </div>
        ) : (
          <div className="space-y-2">{renderNodes(tree)}</div>
        )}
      </Card>
    </div>
  );
}