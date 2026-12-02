import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Save,
  X,
} from 'lucide-react';
import type { ExtractedProposal, FullKnowledgeProfile } from '@/lib/aiKnowledge/types';
import type { QualityReport } from '@/lib/aiKnowledge/quality';

interface Props {
  full: FullKnowledgeProfile;
  quality: QualityReport;
  analyzing: boolean;
  onAnalyzeSite: (extraUrls: string[]) => Promise<void>;
  onAcceptProposal: (proposal: ExtractedProposal) => Promise<void>;
  onRejectProposal: (proposalId: string) => Promise<void>;
  onAcceptAllSafe: () => Promise<void>;
  onSaveVersion: () => Promise<void>;
  onJumpTab: (tab: string) => void;
}

const KIND_LABELS: Record<ExtractedProposal['kind'], { label: string; cls: string }> = {
  fact: { label: 'Факт', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  company_claim: { label: 'Заявление компании', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  needs_review: { label: 'Требует проверки', cls: 'bg-primary/15 text-primary border-primary/30' },
};

export function OverviewTab({
  full,
  quality,
  analyzing,
  onAnalyzeSite,
  onAcceptProposal,
  onRejectProposal,
  onAcceptAllSafe,
  onSaveVersion,
  onJumpTab,
}: Props) {
  const [extraUrlsText, setExtraUrlsText] = useState('');
  const pending = full.profile.pending_proposals.filter((p) => p.status === 'pending');
  const safePendingCount = pending.filter((p) => !p.conflict_note).length;

  const handleRunAnalysis = async () => {
    const extras = extraUrlsText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    await onAnalyzeSite(extras);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 space-y-1">
          <div className="text-xs text-muted-foreground">Техническая полнота профиля</div>
          <div className="text-2xl font-semibold text-foreground">{quality.technicalCompletenessPct}%</div>
          <div className="text-[11px] text-muted-foreground">Не является показателем AI-видимости</div>
        </Card>
        <Card className="p-4 space-y-1">
          <div className="text-xs text-muted-foreground">Подтверждённые факты</div>
          <div className="text-2xl font-semibold text-foreground">
            {quality.verifiedFactsCount} / {quality.totalFactsCount}
          </div>
          <div className="text-[11px] text-muted-foreground">Источников: {full.sources.length}</div>
        </Card>
        <Card className="p-4 space-y-1">
          <div className="text-xs text-muted-foreground">Каталог и FAQ</div>
          <div className="text-2xl font-semibold text-foreground">
            {full.products.length + full.services.length} / {full.faqs.length}
          </div>
          <div className="text-[11px] text-muted-foreground">
            Товаров: {full.products.length} · Услуг: {full.services.length}
          </div>
        </Card>
        <Card className="p-4 space-y-1">
          <div className="text-xs text-muted-foreground">Версия и документы</div>
          <div className="text-2xl font-semibold text-foreground">v{full.profile.current_version}</div>
          <div className="text-[11px] text-muted-foreground">
            {quality.docsSyncStatus === 'synced'
              ? 'Все 4 файла синхронизированы'
              : quality.docsSyncStatus === 'not_saved'
                ? 'Документы ещё не зафиксированы'
                : 'Требуется перегенерация файлов'}
          </div>
        </Card>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary" /> Анализ сайта и сбор сведений
            </h3>
            <p className="text-xs text-muted-foreground max-w-2xl">
              Система проверит главную страницу, robots.txt, sitemap.xml, llms.txt и ключевые разделы сайта.
              Найденные данные попадают на проверку и не перезаписывают профиль автоматически.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onSaveVersion}>
              <Save className="w-3.5 h-3.5 mr-1.5" /> Сохранить версию v{full.profile.current_version + 1}
            </Button>
            <Button size="sm" onClick={handleRunAnalysis} disabled={analyzing || !full.profile.site_url}>
              {analyzing ? (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              )}
              {analyzing ? 'Анализируем сайт...' : 'Запустить анализ сайта'}
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs text-muted-foreground">
            Дополнительные URL сайта для анализа (необязательно, по одному в строке)
          </label>
          <Textarea
            rows={2}
            value={extraUrlsText}
            onChange={(e) => setExtraUrlsText(e.target.value)}
            placeholder={`${full.profile.site_url || 'https://example.ru'}/about\n${full.profile.site_url || 'https://example.ru'}/certificates`}
          />
        </div>
        {full.profile.last_analyzed_at && (
          <div className="text-xs text-muted-foreground">
            Последний анализ: {new Date(full.profile.last_analyzed_at).toLocaleString('ru-RU')}
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Сведения на проверку ({pending.length})
            </h3>
            <p className="text-xs text-muted-foreground">
              Подтвердите проверенные сведения или отклоните лишнее. Факты и рекламные заявления разделены.
            </p>
          </div>
          {safePendingCount > 0 && (
            <Button variant="outline" size="sm" onClick={onAcceptAllSafe}>
              <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Принять без конфликтов ({safePendingCount})
            </Button>
          )}
        </div>

        {pending.length === 0 ? (
          <div className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-lg">
            Нет неподтверждённых предложений. Запустите анализ сайта или заполните разделы вручную.
          </div>
        ) : (
          <div className="space-y-2.5">
            {pending.map((p) => {
              const badge = KIND_LABELS[p.kind];
              return (
                <div
                  key={p.id}
                  className="p-3.5 rounded-lg border border-border bg-secondary/30 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className={badge.cls}>{badge.label}</Badge>
                      <span className="text-xs font-medium text-foreground">{p.field_label}</span>
                      <span className="text-[11px] text-muted-foreground">({p.section})</span>
                    </div>
                    <p className="text-sm text-foreground break-words">{p.proposed_value}</p>
                    {p.conflict_note && (
                      <div className="flex items-start gap-1.5 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded px-2.5 py-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>Конфликт: {p.conflict_note}</span>
                      </div>
                    )}
                    {p.id.startsWith('brief-') && <div className="text-xs text-muted-foreground">Источник: бриф клиента</div>}
                    {p.source_url && <a
                      href={p.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline break-all"
                    >
                      {p.source_url} <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => onAcceptProposal(p)}>
                      <Check className="w-3.5 h-3.5 mr-1 text-emerald-400" /> Принять
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => onRejectProposal(p.id)}>
                      <X className="w-3.5 h-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="p-4 flex flex-wrap items-center justify-between gap-3 border-primary/20 bg-primary/5">
        <div className="text-xs text-muted-foreground max-w-3xl">{quality.visibilityDisclaimer}</div>
        <Button size="sm" variant="outline" onClick={() => onJumpTab('quality')}>
          Открыть проверку качества
        </Button>
      </Card>
    </div>
  );
}