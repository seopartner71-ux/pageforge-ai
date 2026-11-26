import { useEffect, useRef, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  FileDown,
  ImagePlus,
  Loader2,
  MapPin,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useLang } from "@/contexts/LangContext";
import {
  MAX_SCREENSHOTS,
  prepareScreenshotsForUpload,
  requestYandexBusinessAudit,
  type AuditStage,
  type YandexBusinessAuditReport,
} from "@/lib/yandexBusiness/types";
import { downloadYandexBusinessDocx } from "@/lib/yandexBusiness/exportDocx";
import { YandexBusinessReportView } from "@/components/yandexBusiness/YandexBusinessReportView";

const STORAGE_KEY = "yb_audit_last_report_v1";

interface LocalImage {
  id: string;
  file: File;
  previewUrl: string;
}

export default function YandexBusinessAuditPage() {
  const { lang } = useLang();
  const tx = (ru: string, en: string) => (lang === "ru" ? ru : en);

  const [images, setImages] = useState<LocalImage[]>([]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<AuditStage>("reading");
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [report, setReport] = useState<YandexBusinessAuditReport | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as YandexBusinessAuditReport) : null;
    } catch {
      return null;
    }
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
      images.forEach((im) => URL.revokeObjectURL(im.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const appendFiles = (incoming: FileList | File[]) => {
    const list = Array.from(incoming).filter((f) => f.type.startsWith("image/"));
    if (!list.length) {
      toast.error(tx("Добавьте изображения PNG, JPG или WebP", "Please upload PNG, JPG, or WebP images"));
      return;
    }
    setImages((prev) => {
      const room = MAX_SCREENSHOTS - prev.length;
      if (room <= 0) {
        toast.error(tx(`Максимум ${MAX_SCREENSHOTS} скриншотов`, `Maximum ${MAX_SCREENSHOTS} screenshots`));
        return prev;
      }
      const accepted = list.slice(0, room).map((file) => ({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      if (list.length > room) {
        toast.info(tx(`Добавлено ${room} из ${list.length} (лимит ${MAX_SCREENSHOTS})`, `Added ${room} of ${list.length} (limit ${MAX_SCREENSHOTS})`));
      }
      return [...prev, ...accepted];
    });
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (busy) return;
      const files = Array.from(e.clipboardData?.items ?? [])
        .filter((it) => it.type.startsWith("image/"))
        .map((it) => it.getAsFile())
        .filter((f): f is File => f !== null);
      if (files.length) appendFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  const removeImage = (id: string) => {
    setImages((prev) => {
      const found = prev.find((i) => i.id === id);
      if (found) URL.revokeObjectURL(found.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (images.length === 0 && !notes.trim()) {
      toast.error(tx("Загрузите скриншоты или вставьте текст аудита", "Upload screenshots or paste audit text"));
      return;
    }

    const abort = new AbortController();
    controllerRef.current = abort;
    setBusy(true);
    setError("");
    setStage("reading");

    try {
      const encodedImages = images.length ? await prepareScreenshotsForUpload(images.map((i) => i.file)) : [];
      const nextReport = await requestYandexBusinessAudit({
        images: encodedImages,
        notes: notes.trim(),
        signal: abort.signal,
        onStage: setStage,
      });
      setReport(nextReport);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextReport));
      } catch {
        // ignore storage quota errors
      }
      toast.success(tx("Клиентский отчёт и вывод ИИ готовы", "Client report and AI conclusion ready"));
    } catch (err) {
      if (!abort.signal.aborted) {
        setError(err instanceof Error ? err.message : tx("Ошибка формирования отчёта", "Failed to generate report"));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    if (!report) return;
    setExporting(true);
    try {
      await downloadYandexBusinessDocx(report);
      toast.success(tx("Отчёт для клиента сохранён в Word", "Client report saved to Word"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tx("Ошибка выгрузки Word", "Word export failed"));
    } finally {
      setExporting(false);
    }
  };

  const clearReport = () => {
    setReport(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  const stageText: Record<AuditStage, string> = {
    reading: tx("Читаю скриншоты и извлекаю показатели…", "Reading screenshots and extracting metrics…"),
    reasoning: tx("Анализирую карточку и готовлю экспертный вывод ИИ…", "Analyzing the card and drafting AI conclusion…"),
    formatting: tx("Собираю структуру клиентского отчёта…", "Structuring the client report…"),
    analyzing: tx("Идёт обработка материалов…", "Processing materials…"),
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container max-w-5xl py-6 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold flex items-center gap-2 text-foreground">
              <MapPin className="w-6 h-6 text-primary" />
              {tx("Аудит карточки ЯБ", "Yandex Business Card Audit")}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {tx(
                "Загрузите скриншоты стороннего аудита — сервис соберёт чистый клиентский отчёт, экспертный вывод ИИ и документ Word.",
                "Upload screenshots of an external card audit to build a clean client report, AI conclusion, and Word file.",
              )}
            </p>
          </div>
          {report && (
            <div className="flex items-center gap-2 flex-wrap">
              <Button onClick={handleExport} disabled={exporting || busy} className="gap-2">
                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                {tx("Скачать отчёт (Word)", "Download report (Word)")}
              </Button>
              <Button type="button" variant="ghost" size="icon" disabled={busy} onClick={clearReport} title={tx("Очистить отчёт", "Clear report")} aria-label={tx("Очистить отчёт", "Clear report")}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>

        <form onSubmit={handleGenerate} className="space-y-4 border-y border-border py-5">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!busy && e.dataTransfer.files.length) appendFiles(e.dataTransfer.files);
            }}
            className="rounded-lg border-2 border-dashed border-border hover:border-primary/60 transition-colors p-6 text-center space-y-2 bg-muted/20"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) appendFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <ImagePlus className="w-8 h-8 text-primary mx-auto" />
            <div className="text-sm font-medium text-foreground">
              {tx("Перетащите скриншоты сюда, вставьте Ctrl+V или выберите файлы", "Drop screenshots here, paste with Ctrl+V, or choose files")}
            </div>
            <p className="text-xs text-muted-foreground">
              {tx(`До ${MAX_SCREENSHOTS} изображений (PNG, JPG, WebP) · Загружено: ${images.length}`, `Up to ${MAX_SCREENSHOTS} images (PNG, JPG, WebP) · Added: ${images.length}`)}
            </p>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileInputRef.current?.click()}>
              {tx("Выбрать скриншоты", "Choose screenshots")}
            </Button>
          </div>

          {images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {images.map((im, idx) => (
                <div key={im.id} className="relative group rounded-md overflow-hidden border border-border bg-muted aspect-[4/3]">
                  <img src={im.previewUrl} alt={`Скриншот ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => removeImage(im.id)}
                    aria-label={tx(`Удалить скриншот ${idx + 1}`, `Remove screenshot ${idx + 1}`)}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-background/85 text-foreground flex items-center justify-center hover:bg-destructive hover:text-destructive-foreground transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="yb-notes" className="text-xs font-medium text-muted-foreground">
              {tx("Дополнительный текст из аудита или комментарии (необязательно)", "Additional audit text or notes (optional)")}
            </label>
            <Textarea
              id="yb-notes"
              value={notes}
              disabled={busy}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder={tx("Можно вставить скопированный текст отчёта, список запросов или уточнение по клиенту…", "Optionally paste copied report text, query list, or client context…")}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy || (images.length === 0 && !notes.trim())} className="gap-2">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {tx("Сформировать отчёт и вывод ИИ", "Generate report & AI conclusion")}
            </Button>
            {busy && (
              <Button type="button" variant="outline" onClick={() => controllerRef.current?.abort()} className="gap-2">
                <Square className="w-4 h-4" />
                {tx("Остановить", "Stop")}
              </Button>
            )}
            {busy && <span role="status" className="text-sm text-muted-foreground">{stageText[stage]}</span>}
          </div>
        </form>

        {error && (
          <div role="alert" className="rounded-md border border-destructive bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {report && <YandexBusinessReportView report={report} />}
      </main>
    </div>
  );
}