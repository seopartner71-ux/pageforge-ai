import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { QualityReport } from '@/lib/aiKnowledge/quality';

interface Props {
  quality: QualityReport;
  onJumpTab: (tab: string) => void;
}

export function QualityTab({ quality, onJumpTab }: Props) {
  return (
    <div className="space-y-6">
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">Техническая полнота и качество профиля</div>
            <div className="text-3xl font-bold text-foreground">{quality.technicalCompletenessPct}%</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline" className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
              OK: {quality.passedCount}
            </Badge>
            <Badge variant="outline" className="bg-amber-500/15 text-amber-400 border-amber-500/30">
              Внимание: {quality.warningCount}
            </Badge>
            <Badge variant="outline" className="bg-destructive/15 text-destructive border-destructive/30">
              Ошибки: {quality.errorCount}
            </Badge>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-secondary overflow-hidden">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${quality.technicalCompletenessPct}%` }}
          />
        </div>

        <div className="flex items-start gap-2.5 p-3 rounded-lg border border-primary/20 bg-primary/5 text-xs text-muted-foreground">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <span>{quality.visibilityDisclaimer}</span>
        </div>
      </Card>

      <div className="space-y-2.5">
        {quality.checks.map((item) => (
          <Card key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              {item.status === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : item.status === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-medium text-foreground">{item.title}</div>
                <p className="text-xs text-muted-foreground">{item.detail}</p>
                {item.recommendation && (
                  <p className="text-xs text-primary">Рекомендация: {item.recommendation}</p>
                )}
              </div>
            </div>
            {item.status !== 'ok' && (
              <Button size="sm" variant="outline" className="shrink-0" onClick={() => onJumpTab(item.targetTab)}>
                Исправить
              </Button>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}