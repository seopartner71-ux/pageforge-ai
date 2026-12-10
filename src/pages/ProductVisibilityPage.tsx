import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Plus, ShoppingBag, Trash2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { listStudies, deleteStudy } from '@/lib/productVisibility/store';
import { KIND_LABELS } from '@/lib/productVisibility/types';
import { CreateStudyDialog } from '@/components/productVisibility/CreateStudyDialog';

export default function ProductVisibilityPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<any>(null);
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['pv-studies'], queryFn: listStudies });
  const del = useMutation({
    mutationFn: deleteStudy,
    onSuccess: () => { toast.success('Отчёт удалён'); qc.invalidateQueries({ queryKey: ['pv-studies'] }); },
    onError: (e: any) => toast.error(e.message),
  });
  const filtered = data.filter((s) => !q || `${s.title} ${s.domain} ${s.period_label}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold flex items-center gap-2"><ShoppingBag className="w-6 h-6 text-primary" />Товарная видимость</h1>
            <p className="text-sm text-muted-foreground max-w-2xl mt-1">
              Загрузите выгрузки Яндекс Товаров — «Видимость в Поиске», «Анализ цен», «Показатели по рынку». Система рассчитает показатели, найдёт проблемы и точки роста, подготовит экспертные выводы и план SEO-работ.
            </p>
          </div>
          <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" />Создать анализ</Button>
        </div>
        <Input className="max-w-sm" placeholder="Поиск по названию, домену, периоду" value={q} onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })} />
        <Card className="divide-y divide-border">
          {isLoading ? <div className="p-6 text-center"><Loader2 className="w-5 h-5 animate-spin inline" /></div>
            : !filtered.length ? <div className="p-8 text-center text-sm text-muted-foreground">{data.length ? 'Ничего не найдено' : 'Пока нет исследований. Нажмите «Создать анализ».'}</div>
            : filtered.map((s) => (
              <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <Link to={`/product-visibility/${s.id}`} className="min-w-0 flex-1">
                  <div className="font-medium hover:text-primary truncate">{s.title}</div>
                  <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    <span>{s.domain}</span><span>Период: {s.period_label || '—'}</span>
                    <span>Создан: {new Date(s.created_at).toLocaleDateString('ru-RU')}</span>
                    <span>{(s.sources || []).map((x) => KIND_LABELS[x.kind]).join(', ')}</span>
                  </div>
                </Link>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{s.status === 'ready' ? 'Рассчитан' : s.status}</Badge>
                  {s.ai_status === 'done' && <Badge variant="outline">Выводы ИИ</Badge>}
                  <Button size="icon" variant="ghost" aria-label="Удалить отчёт" onClick={() => setToDelete(s)}><Trash2 className="w-4 h-4" /></Button>
                </div>
              </div>
            ))}
        </Card>
      </main>
      <CreateStudyDialog open={open} onOpenChange={setOpen} onCreated={(id) => { setOpen(false); qc.invalidateQueries({ queryKey: ['pv-studies'] }); nav(`/product-visibility/${id}`); }} />
      <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Удалить отчёт?</AlertDialogTitle>
            <AlertDialogDescription>«{toDelete?.title}» и загруженные исходные файлы будут удалены без возможности восстановления.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Отмена</AlertDialogCancel><AlertDialogAction onClick={() => { del.mutate(toDelete); setToDelete(null); }}>Удалить</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
