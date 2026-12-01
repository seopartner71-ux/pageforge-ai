import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { saveAs } from 'file-saver';
import { toast } from 'sonner';
import {
  Download,
  Copy,
  RefreshCw,
  KeyRound,
  FlaskConical,
  Trash2,
  Pause,
  Play,
  Terminal,
  Check,
} from 'lucide-react';
import type {
  AiTrafficSite,
  IngestBatchRow,
  SiteCredentials,
} from '@/lib/aiTraffic/types';
import {
  generateJsReferralSnippet,
  generateWpPluginZip,
} from '@/lib/aiTraffic/wpPluginGenerator';

interface Props {
  site: AiTrafficSite;
  ingestUrl: string;
  credentials: SiteCredentials | null;
  batches: IngestBatchRow[];
  busyAction: string | null;
  onRotateKeys: () => void;
  onTestPing: () => void;
  onCleanupExpired: () => void;
  onUpdateSettings: (patch: {
    status?: 'active' | 'paused';
    monthly_event_limit?: number;
    raw_retention_days?: number;
    collect_js_referrals?: boolean;
  }) => void;
  onDeleteSite: () => void;
}

export function AiTrafficSetupTab({
  site,
  ingestUrl,
  credentials,
  batches,
  busyAction,
  onRotateKeys,
  onTestPing,
  onCleanupExpired,
  onUpdateSettings,
  onDeleteSite,
}: Props) {
  const [monthlyLimit, setMonthlyLimit] = useState(String(site.monthly_event_limit));
  const [retentionDays, setRetentionDays] = useState(String(site.raw_retention_days));
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyValue = async (label: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedKey(label);
    toast.success(`Скопировано: ${label}`);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleDownloadZip = () => {
    const blob = generateWpPluginZip({
      ingestUrl,
      domain: site.domain,
      publicToken: site.public_token,
    });
    saveAs(blob, `ai-traffic-monitor-wp-${site.domain}.zip`);
    toast.success('Архив WordPress-плагина скачан');
  };

  const jsSnippet = generateJsReferralSnippet(ingestUrl, site.public_token);

  const handleSaveLimits = () => {
    const limitNum = Number(monthlyLimit);
    const daysNum = Number(retentionDays);
    if (!Number.isInteger(limitNum) || limitNum < 1000 || limitNum > 5000000) {
      toast.error('Лимит событий должен быть от 1 000 до 5 000 000');
      return;
    }
    if (!Number.isInteger(daysNum) || daysNum < 1 || daysNum > 90) {
      toast.error('Срок хранения сырых событий: от 1 до 90 дней');
      return;
    }
    onUpdateSettings({ monthly_event_limit: limitNum, raw_retention_days: daysNum });
  };

  const accessLogCmd = `grep -iE "GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Google-Extended|Bytespider|YandexAdditional" /var/log/nginx/access.log | wc -l`;

  return (
    <div className="space-y-6">
      {credentials && (
        <Card className="p-5 border-emerald-500/40 bg-emerald-500/5 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
              <KeyRound className="w-4 h-4" />
              Сохраните ключи подключения сейчас — они показываются один раз
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            В базе хранится только SHA-256 хэш API-ключа. Вставьте эти значения в настройках WordPress-плагина (<code className="font-mono">Настройки → AI Traffic Monitor</code>). При потере можно перевыпустить ключи.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {(
              [
                ['Endpoint URL', credentials.ingest_url],
                ['API Key (X-AITM-Key)', credentials.api_key],
                ['Signing Secret (HMAC)', credentials.signing_secret],
                ['Public Token (JS)', credentials.public_token],
              ] as const
            ).map(([lbl, val]) => (
              <div key={lbl} className="space-y-1">
                <div className="text-muted-foreground font-medium">{lbl}</div>
                <div className="flex items-center gap-1.5">
                  <Input readOnly value={val} className="font-mono text-xs h-8 bg-background" />
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 shrink-0"
                    onClick={() => copyValue(lbl, val)}
                  >
                    {copiedKey === lbl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 border-border bg-card space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">1. Установка WordPress-плагина</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Плагин создаёт локальную таблицу очереди (макс. 2 000 строк), фильтрует только AI-ботов и AI-переходы и отправляет их пакетами с HMAC-SHA256 подписью по WP-Cron каждые 5 минут.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button size="sm" onClick={handleDownloadZip}>
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Скачать плагин (.zip)
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onRotateKeys}
              disabled={busyAction !== null}
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${busyAction === 'rotate' ? 'animate-spin' : ''}`} />
              Перевыпустить ключи
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onTestPing}
              disabled={busyAction !== null}
            >
              <FlaskConical className="w-3.5 h-3.5 mr-1.5" />
              {busyAction === 'ping' ? 'Отправка…' : 'Тест классификации (is_test)'}
            </Button>
          </div>
          <div className="text-xs text-muted-foreground border-t border-border pt-3 space-y-1">
            <p className="font-medium text-foreground">Версия 1.0.3 · AI-переходы передаются через сам сайт, есть самопроверка</p>
            <p>Обновите плагин загрузкой ZIP с заменой установленной версии, без удаления — настройки сохранятся.</p>
            <p>В настройках WordPress → AI Traffic Monitor включите журнал на 15 минут, повторите чтение сайта в Grok и скачайте CSV.</p>
            <p>До 100 записей, удаление через час; без IP и параметров ссылок, отдельно от статистики ИИ; запросы из кэша до WordPress не видны.</p>
          </div>
          <div className="text-xs text-muted-foreground space-y-1 border-t border-border pt-3">
            <div>
              Префикс активного ключа: <code className="font-mono text-foreground">{site.key_prefix}…</code>
            </div>
            <div>
              Последний heartbeat плагина:{' '}
              <span className="text-foreground">
                {site.last_heartbeat_at ? new Date(site.last_heartbeat_at).toLocaleString('ru-RU') : 'ещё не поступал'}
              </span>
              {site.plugin_version ? ` (v${site.plugin_version})` : ''}
            </div>
          </div>
        </Card>

        <Card className="p-5 border-border bg-card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">2. Лимиты и хранение данных</h3>
            <Badge variant="outline" className={site.status === 'active' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/10 text-amber-400 border-amber-500/30'}>
              {site.status === 'active' ? 'Сбор активен' : 'На паузе'}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Лимит событий / мес.</Label>
              <Input
                type="number"
                min={1000}
                max={5000000}
                value={monthlyLimit}
                onChange={(e) => setMonthlyLimit(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Хранение сырых логов (дн.)</Label>
              <Input
                type="number"
                min={1}
                max={90}
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <Label htmlFor="js-ref-switch" className="text-xs text-muted-foreground cursor-pointer">
              Принимать подтверждённые JS-переходы людей (public_token)
            </Label>
            <Switch
              id="js-ref-switch"
              checked={site.collect_js_referrals}
              onCheckedChange={(checked) => onUpdateSettings({ collect_js_referrals: checked })}
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap pt-1">
            <Button size="sm" variant="secondary" onClick={handleSaveLimits} disabled={busyAction !== null}>
              Сохранить лимиты
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onUpdateSettings({ status: site.status === 'active' ? 'paused' : 'active' })
              }
              disabled={busyAction !== null}
            >
              {site.status === 'active' ? (
                <>
                  <Pause className="w-3.5 h-3.5 mr-1.5" /> Пауза
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 mr-1.5" /> Возобновить
                </>
              )}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onCleanupExpired}
              disabled={busyAction !== null}
            >
              Очистить старые логи
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-red-400 hover:text-red-300 hover:bg-red-500/10 ml-auto"
              onClick={onDeleteSite}
              disabled={busyAction !== null}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1" />
              Удалить сайт
            </Button>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 border-border bg-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Отдельный JS-сниппет переходов</h3>
              <p className="text-xs text-muted-foreground">
                Только для сайтов без плагина. На WordPress не вставляйте: плагин сам передаёт переходы через сайт, а при выключенном JS-трекере учитывает их на сервере — сниппет даст двойной счёт.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => copyValue('JS-сниппет', jsSnippet)}>
              <Copy className="w-3.5 h-3.5 mr-1.5" /> Копировать
            </Button>
          </div>
          <pre className="p-3 rounded-lg bg-muted/50 border border-border text-[11px] font-mono overflow-x-auto max-h-40 text-muted-foreground">
            {jsSnippet}
          </pre>
        </Card>

        <Card className="p-5 border-border bg-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">Сверка с серверным access.log</h3>
            </div>
            <Button size="sm" variant="outline" onClick={() => copyValue('Команда access.log', accessLogCmd)}>
              <Copy className="w-3.5 h-3.5 mr-1.5" /> Копировать
            </Button>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            На пилотном запуске сравните количество хитов AI-ботов в плагине с исходным логом Nginx/Apache, чтобы увидеть, сколько запросов уходит в кэш CDN или блокируется WAF до PHP:
          </p>
          <pre className="p-3 rounded-lg bg-muted/50 border border-border text-[11px] font-mono overflow-x-auto text-foreground">
            {accessLogCmd}
          </pre>
        </Card>
      </div>

      <Card className="border-border bg-card overflow-hidden">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-foreground">Последние принятые пакеты от WordPress</h3>
          <p className="text-xs text-muted-foreground">
            Диагностика доставки, дублей по event_id и отклонённых записей
          </p>
        </div>
        {batches.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            Пакеты от WordPress-плагина ещё не поступали.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-muted-foreground border-b border-border">
                <tr>
                  <th className="text-left font-medium px-4 py-2">Время</th>
                  <th className="text-left font-medium px-3 py-2">Batch ID</th>
                  <th className="text-right font-medium px-3 py-2">Получено</th>
                  <th className="text-right font-medium px-3 py-2">Принято</th>
                  <th className="text-right font-medium px-3 py-2">Дубли</th>
                  <th className="text-right font-medium px-3 py-2">Отклонено</th>
                  <th className="text-right font-medium px-4 py-2">Версия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-2 font-mono text-[11px] text-muted-foreground">
                      {new Date(b.created_at).toLocaleString('ru-RU')}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-foreground">{b.batch_id.slice(0, 14)}…</td>
                    <td className="px-3 py-2 text-right font-mono">{b.received_count}</td>
                    <td className="px-3 py-2 text-right font-mono text-emerald-400">{b.accepted_count}</td>
                    <td className="px-3 py-2 text-right font-mono text-muted-foreground">{b.duplicate_count}</td>
                    <td className="px-3 py-2 text-right font-mono text-amber-400">{b.rejected_count}</td>
                    <td className="px-4 py-2 text-right text-muted-foreground">{b.plugin_version ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}