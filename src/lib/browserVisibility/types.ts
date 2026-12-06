import type { Database } from '@/integrations/supabase/types';
export type BrowserBatch = Database['public']['Tables']['radar_browser_batches']['Row'];
export type BrowserCheck = Database['public']['Tables']['radar_browser_checks']['Row'];
export type BrowserHistory = { batches: BrowserBatch[]; checks: BrowserCheck[]; can_start: boolean; connected: boolean };
