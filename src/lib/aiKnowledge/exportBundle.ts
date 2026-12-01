import { saveAs } from 'file-saver';
import { buildZipArchive } from '@/lib/aiTraffic/zipBuilder';
import type { DocumentType } from './types';
import type { GeneratedBundle } from './generators';

export const DOCUMENT_FILE_META: Record<
  DocumentType,
  { filename: string; mime: string; label: string; description: string }
> = {
  llm_info_html: {
    filename: 'llm-info.html',
    mime: 'text/html;charset=utf-8',
    label: 'LLM Info HTML',
    description: 'Публичная справочная HTML-страница с микроразметкой JSON-LD',
  },
  llms_txt: {
    filename: 'llms.txt',
    mime: 'text/plain;charset=utf-8',
    label: 'llms.txt',
    description: 'Краткая навигация по компании и ключевым ресурсам',
  },
  llms_full_txt: {
    filename: 'llms-full.txt',
    mime: 'text/plain;charset=utf-8',
    label: 'llms-full.txt',
    description: 'Расширенная текстовая база знаний о компании',
  },
  ai_info_json: {
    filename: 'ai-info.json',
    mime: 'application/json;charset=utf-8',
    label: 'ai-info.json',
    description: 'Структурированный JSON-профиль сущностей, каталога, фактов и источников',
  },
};

export function downloadSingleDocument(docType: DocumentType, content: string): void {
  const meta = DOCUMENT_FILE_META[docType];
  const blob = new Blob([content], { type: meta.mime });
  saveAs(blob, meta.filename);
}

export function downloadAllDocumentsZip(bundle: GeneratedBundle, domain: string): void {
  const safeDomain = (domain || 'profile').replace(/[^a-zA-Z0-9.-]+/g, '-').replace(/^-|-$/g, '');
  const bytes = buildZipArchive([
    { path: 'llm-info.html', content: bundle.llm_info_html },
    { path: 'llms.txt', content: bundle.llms_txt },
    { path: 'llms-full.txt', content: bundle.llms_full_txt },
    { path: 'ai-info.json', content: bundle.ai_info_json },
  ]);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
  saveAs(blob, `ai-knowledge-profile-${safeDomain}.zip`);
}