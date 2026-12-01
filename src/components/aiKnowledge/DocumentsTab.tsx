import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Archive, Check, Copy, Download, Eye, Code2, Save, Info } from 'lucide-react';
import { generateAllDocuments } from '@/lib/aiKnowledge/generators';
import {
  DOCUMENT_FILE_META,
  downloadAllDocumentsZip,
  downloadSingleDocument,
} from '@/lib/aiKnowledge/exportBundle';
import type {
  DocumentType,
  FullKnowledgeProfile,
  KnowledgeDocumentRow,
  TechnicalInfoData,
} from '@/lib/aiKnowledge/types';

interface Props {
  full: FullKnowledgeProfile;
  savedDocs: KnowledgeDocumentRow[];
  saving: boolean;
  onSaveTechnical: (tech: TechnicalInfoData) => Promise<void>;
  onPersistDocuments: (
    docs: Array<{ doc_type: DocumentType; content: string; content_hash: string }>,
  ) => Promise<void>;
}

const DOC_TABS: DocumentType[] = ['llm_info_html', 'llms_txt', 'llms_full_txt', 'ai_info_json'];

export function DocumentsTab({
  full,
  savedDocs,
  saving,
  onSaveTechnical,
  onPersistDocuments,
}: Props) {
  const [tech, setTech] = useState<TechnicalInfoData>(full.profile.technical);
  const [activeDoc, setActiveDoc] = useState<DocumentType>('llm_info_html');
  const [htmlMode, setHtmlMode] = useState<'preview' | 'code'>('preview');
  const [copied, setCopied] = useState(false);

  const liveFull = useMemo(
    () => ({ ...full, profile: { ...full.profile, technical: tech } }),
    [full, tech],
  );
  const bundle = useMemo(() => generateAllDocuments(liveFull), [liveFull]);

  const activeContent = bundle[activeDoc];
  const savedMap = new Map(savedDocs.map((d) => [d.doc_type, d]));
  const allSynced =
    savedDocs.length === 4 && DOC_TABS.every((dt) => savedMap.get(dt)?.content_hash === bundle.hashes[dt]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handlePersistAll = async () => {
    await onSaveTechnical(tech);
    await onPersistDocuments(
      DOC_TABS.map((doc_type) => ({
        doc_type,
        content: bundle[doc_type],
        content_hash: bundle.hashes[doc_type],
      })),
    );
  };

  return (
    <div className="space-y-6">
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Настройки публичной страницы LLM Info и технических файлов</h3>
            <p className="text-xs text-muted-foreground">
              Все 4 формата (HTML, llms.txt, llms-full.txt, ai-info.json) строятся синхронно из единой базы профиля.
            </p>
          </div>
          <Badge variant="outline" className={allSynced ? 'text-emerald-400 border-emerald-500/30' : 'text-amber-400 border-amber-500/30'}>
            {allSynced ? 'Все 4 файла зафиксированы и согласованы' : 'Есть незафиксированные изменения'}
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-xs text-muted-foreground">URL страницы LLM Info</label>
            <Input value={tech.llm_info_url} onChange={(e) => setTech({ ...tech, llm_info_url: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Canonical URL</label>
            <Input value={tech.canonical_url} onChange={(e) => setTech({ ...tech, canonical_url: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Заголовок страницы (title)</label>
            <Input value={tech.page_title} onChange={(e) => setTech({ ...tech, page_title: e.target.value })} placeholder="Авто из названия бренда" />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs text-muted-foreground">Описание (meta description)</label>
            <Textarea rows={2} value={tech.page_description} onChange={(e) => setTech({ ...tech, page_description: e.target.value })} />
          </div>
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground">Дата обновления</label>
                <Input type="date" value={tech.updated_date_label} onChange={(e) => setTech({ ...tech, updated_date_label: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Язык (lang)</label>
                <Input value={tech.language} onChange={(e) => setTech({ ...tech, language: e.target.value })} placeholder="ru" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
              <input type="checkbox" checked={tech.indexable} onChange={(e) => setTech({ ...tech, indexable: e.target.checked })} />
              Разрешить индексацию (index, follow)
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-border text-xs">
          {([
            ['llms.txt', tech.llms_txt],
            ['llms-full.txt', tech.llms_full_txt],
            ['ai-info.json', tech.ai_info_json],
            ['sitemap.xml', tech.sitemap_xml],
            ['robots.txt', tech.robots_txt],
          ] as const).map(([label, item]) => (
            <div key={label} className="p-2 rounded border border-border bg-secondary/20">
              <div className="font-medium text-foreground">{label}</div>
              <div className="text-[11px] text-muted-foreground">
                {item.status === 'found' ? 'Найден на сайте' : item.status === 'missing' ? 'Отсутствует' : 'Не проверялся'}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={handlePersistAll} disabled={saving}>
            <Save className="w-3.5 h-3.5 mr-1.5" /> {saving ? 'Сохранение...' : 'Сформировать и зафиксировать все 4 файла'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => downloadAllDocumentsZip(bundle, full.profile.domain)}>
            <Archive className="w-3.5 h-3.5 mr-1.5" /> Скачать всё одним ZIP
          </Button>
        </div>
      </Card>

      <Card className="p-4 border-border bg-secondary/20 flex items-start gap-2.5 text-xs text-muted-foreground">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div>
          <strong className="text-foreground">Режим публикации:</strong> сейчас доступен{' '}
          <span className="text-foreground">Режим 1 (Экспорт файлов)</span> — скачайте и разместите файлы на своём сервере.
          Автоматическая публикация на внешний сайт (WordPress) не подключена и запланирована на следующий этап.
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {DOC_TABS.map((dt) => (
              <Button key={dt} size="sm" variant={activeDoc === dt ? 'default' : 'outline'} onClick={() => setActiveDoc(dt)}>
                {DOCUMENT_FILE_META[dt].label}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {activeDoc === 'llm_info_html' && (
              <Button size="sm" variant="outline" onClick={() => setHtmlMode(htmlMode === 'preview' ? 'code' : 'preview')}>
                {htmlMode === 'preview' ? <Code2 className="w-3.5 h-3.5 mr-1.5" /> : <Eye className="w-3.5 h-3.5 mr-1.5" />}
                {htmlMode === 'preview' ? 'HTML-код' : 'Предпросмотр'}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={handleCopy}>
              {copied ? <Check className="w-3.5 h-3.5 mr-1.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 mr-1.5" />}
              {copied ? 'Скопировано' : 'Копировать'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => downloadSingleDocument(activeDoc, activeContent)}>
              <Download className="w-3.5 h-3.5 mr-1.5" /> Скачать {DOCUMENT_FILE_META[activeDoc].filename}
            </Button>
          </div>
        </div>

        <div className="text-xs text-muted-foreground flex items-center justify-between">
          <span>{DOCUMENT_FILE_META[activeDoc].description}</span>
          <span className="font-mono text-[11px]">hash: {bundle.hashes[activeDoc]}</span>
        </div>

        {activeDoc === 'llm_info_html' && htmlMode === 'preview' ? (
          <iframe
            title="LLM Info HTML Preview"
            sandbox=""
            srcDoc={activeContent}
            className="w-full h-[540px] rounded-lg border border-border bg-white"
          />
        ) : (
          <pre className="w-full max-h-[540px] overflow-auto rounded-lg border border-border bg-background p-4 text-xs font-mono text-foreground whitespace-pre-wrap break-words">
            {activeContent}
          </pre>
        )}
      </Card>
    </div>
  );
}