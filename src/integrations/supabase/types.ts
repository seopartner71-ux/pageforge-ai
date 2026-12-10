export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      ads_accounts: {
        Row: {
          created_at: string
          currency: string
          external_id: string
          id: string
          is_primary: boolean
          last_synced_at: string | null
          name: string
          oauth_client_id: string | null
          project_id: string
          provider: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          external_id?: string
          id?: string
          is_primary?: boolean
          last_synced_at?: string | null
          name: string
          oauth_client_id?: string | null
          project_id: string
          provider?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          external_id?: string
          id?: string
          is_primary?: boolean
          last_synced_at?: string | null
          name?: string
          oauth_client_id?: string | null
          project_id?: string
          provider?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ads_alerts: {
        Row: {
          account_id: string | null
          created_at: string
          id: string
          impact_positive: boolean
          impact_value: number
          is_resolved: boolean
          severity: string
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          id?: string
          impact_positive?: boolean
          impact_value?: number
          is_resolved?: boolean
          severity?: string
          text: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          created_at?: string
          id?: string
          impact_positive?: boolean
          impact_value?: number
          is_resolved?: boolean
          severity?: string
          text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ads_alerts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ads_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ads_audit_axes: {
        Row: {
          account_id: string
          axis: string
          created_at: string
          id: string
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          axis: string
          created_at?: string
          id?: string
          user_id: string
          value?: number
        }
        Update: {
          account_id?: string
          axis?: string
          created_at?: string
          id?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "ads_audit_axes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ads_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ads_campaigns: {
        Row: {
          account_id: string
          created_at: string
          external_id: string
          id: string
          name: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          external_id?: string
          id?: string
          name: string
          status?: string
          user_id: string
        }
        Update: {
          account_id?: string
          created_at?: string
          external_id?: string
          id?: string
          name?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ads_campaigns_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ads_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ads_daily_metrics: {
        Row: {
          account_id: string
          campaign_id: string | null
          clicks: number
          conversions: number
          created_at: string
          date: string
          id: string
          impressions: number
          revenue: number
          spend: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          campaign_id?: string | null
          clicks?: number
          conversions?: number
          created_at?: string
          date: string
          id?: string
          impressions?: number
          revenue?: number
          spend?: number
          user_id: string
        }
        Update: {
          account_id?: string
          campaign_id?: string | null
          clicks?: number
          conversions?: number
          created_at?: string
          date?: string
          id?: string
          impressions?: number
          revenue?: number
          spend?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ads_daily_metrics_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ads_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ads_daily_metrics_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "ads_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      ads_import_jobs: {
        Row: {
          account_id: string
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          imported_campaigns: number
          imported_metric_rows: number
          imported_query_rows: number
          progress: number
          project_id: string
          provider: string
          started_at: string | null
          status: string
          step: string | null
          total: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          imported_campaigns?: number
          imported_metric_rows?: number
          imported_query_rows?: number
          progress?: number
          project_id: string
          provider?: string
          started_at?: string | null
          status?: string
          step?: string | null
          total?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          imported_campaigns?: number
          imported_metric_rows?: number
          imported_query_rows?: number
          progress?: number
          project_id?: string
          provider?: string
          started_at?: string | null
          status?: string
          step?: string | null
          total?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ads_import_jobs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ads_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ads_oauth_tokens: {
        Row: {
          access_token: string
          account_id: string | null
          created_at: string
          expires_at: string | null
          external_login: string | null
          id: string
          oauth_client_id: string | null
          oauth_client_secret: string | null
          provider: string
          refresh_token: string | null
          scope: string | null
          token_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          account_id?: string | null
          created_at?: string
          expires_at?: string | null
          external_login?: string | null
          id?: string
          oauth_client_id?: string | null
          oauth_client_secret?: string | null
          provider?: string
          refresh_token?: string | null
          scope?: string | null
          token_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          account_id?: string | null
          created_at?: string
          expires_at?: string | null
          external_login?: string | null
          id?: string
          oauth_client_id?: string | null
          oauth_client_secret?: string | null
          provider?: string
          refresh_token?: string | null
          scope?: string | null
          token_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ads_oauth_tokens_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ads_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ads_recommendations: {
        Row: {
          account_id: string | null
          created_at: string
          cta: string
          id: string
          savings: number
          status: string
          text: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          cta?: string
          id?: string
          savings?: number
          status?: string
          text: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          created_at?: string
          cta?: string
          id?: string
          savings?: number
          status?: string
          text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ads_recommendations_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ads_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ads_search_queries: {
        Row: {
          account_id: string
          conversions: number
          created_at: string
          date: string
          id: string
          is_negative: boolean
          query: string
          spend: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          conversions?: number
          created_at?: string
          date?: string
          id?: string
          is_negative?: boolean
          query: string
          spend?: number
          user_id: string
        }
        Update: {
          account_id?: string
          conversions?: number
          created_at?: string
          date?: string
          id?: string
          is_negative?: boolean
          query?: string
          spend?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ads_search_queries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ads_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_traffic_bot_rules: {
        Row: {
          bot_category: string
          code: string
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          notes: string | null
          official_ip_cidrs: string[]
          rule_version: string
          source_url: string | null
          ua_patterns: string[]
          updated_at: string
          vendor: string
          verification_method: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          bot_category: string
          code: string
          created_at?: string
          display_name: string
          id?: string
          is_active?: boolean
          notes?: string | null
          official_ip_cidrs?: string[]
          rule_version?: string
          source_url?: string | null
          ua_patterns?: string[]
          updated_at?: string
          vendor: string
          verification_method: string
          verified_at?: string | null
        }
        Update: {
          bot_category?: string
          code?: string
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          official_ip_cidrs?: string[]
          rule_version?: string
          source_url?: string | null
          ua_patterns?: string[]
          updated_at?: string
          vendor?: string
          verification_method?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      ai_traffic_daily_stats: {
        Row: {
          actor_key: string
          actor_name: string
          actor_vendor: string | null
          bot_category: string | null
          event_type: string
          hits_total: number
          id: string
          site_id: string
          stat_date: string
          status_2xx: number
          status_3xx: number
          status_403: number
          status_404: number
          status_5xx: number
          updated_at: string
          user_id: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          actor_key: string
          actor_name: string
          actor_vendor?: string | null
          bot_category?: string | null
          event_type: string
          hits_total?: number
          id?: string
          site_id: string
          stat_date: string
          status_2xx?: number
          status_3xx?: number
          status_403?: number
          status_404?: number
          status_5xx?: number
          updated_at?: string
          user_id: string
          verification_status: string
        }
        Update: {
          actor_key?: string
          actor_name?: string
          actor_vendor?: string | null
          bot_category?: string | null
          event_type?: string
          hits_total?: number
          id?: string
          site_id?: string
          stat_date?: string
          status_2xx?: number
          status_3xx?: number
          status_403?: number
          status_404?: number
          status_5xx?: number
          updated_at?: string
          user_id?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_traffic_daily_stats_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "ai_traffic_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_traffic_events: {
        Row: {
          bot_category: string | null
          bot_code: string | null
          bot_name: string | null
          bot_vendor: string | null
          event_id: string
          event_type: string
          http_status: number | null
          id: string
          ip_pseudo: string | null
          is_test: boolean
          occurred_at: string
          received_at: string
          referral_source: string | null
          referrer_host: string | null
          request_method: string | null
          response_ms: number | null
          rule_version: string | null
          session_id: string | null
          site_id: string
          source_channel: string
          url_path: string
          user_agent: string | null
          user_id: string
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
          verification_reason: string | null
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          bot_category?: string | null
          bot_code?: string | null
          bot_name?: string | null
          bot_vendor?: string | null
          event_id: string
          event_type: string
          http_status?: number | null
          id?: string
          ip_pseudo?: string | null
          is_test?: boolean
          occurred_at: string
          received_at?: string
          referral_source?: string | null
          referrer_host?: string | null
          request_method?: string | null
          response_ms?: number | null
          rule_version?: string | null
          session_id?: string | null
          site_id: string
          source_channel: string
          url_path: string
          user_agent?: string | null
          user_id: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          verification_reason?: string | null
          verification_status: string
        }
        Update: {
          bot_category?: string | null
          bot_code?: string | null
          bot_name?: string | null
          bot_vendor?: string | null
          event_id?: string
          event_type?: string
          http_status?: number | null
          id?: string
          ip_pseudo?: string | null
          is_test?: boolean
          occurred_at?: string
          received_at?: string
          referral_source?: string | null
          referrer_host?: string | null
          request_method?: string | null
          response_ms?: number | null
          rule_version?: string | null
          session_id?: string | null
          site_id?: string
          source_channel?: string
          url_path?: string
          user_agent?: string | null
          user_id?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          verification_reason?: string | null
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_traffic_events_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "ai_traffic_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_traffic_ingest_batches: {
        Row: {
          accepted_count: number
          batch_id: string
          created_at: string
          duplicate_count: number
          id: string
          plugin_version: string | null
          received_count: number
          rejected_count: number
          site_id: string
          source_channel: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_count?: number
          batch_id: string
          created_at?: string
          duplicate_count?: number
          id?: string
          plugin_version?: string | null
          received_count?: number
          rejected_count?: number
          site_id: string
          source_channel: string
          user_id: string
        }
        Update: {
          accepted_count?: number
          batch_id?: string
          created_at?: string
          duplicate_count?: number
          id?: string
          plugin_version?: string | null
          received_count?: number
          rejected_count?: number
          site_id?: string
          source_channel?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_traffic_ingest_batches_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "ai_traffic_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_traffic_insights: {
        Row: {
          created_at: string
          id: string
          insight_json: NonNullable<Json>
          metrics_snapshot: NonNullable<Json>
          model_id: string | null
          period_days: number
          site_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          insight_json: NonNullable<Json>
          metrics_snapshot?: NonNullable<Json>
          model_id?: string | null
          period_days?: number
          site_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          insight_json?: NonNullable<Json>
          metrics_snapshot?: NonNullable<Json>
          model_id?: string | null
          period_days?: number
          site_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_traffic_insights_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "ai_traffic_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_traffic_page_stats: {
        Row: {
          bot_hits: number
          id: string
          last_seen_at: string
          referral_hits: number
          site_id: string
          stat_date: string
          status_2xx: number
          status_3xx: number
          status_403: number
          status_404: number
          status_5xx: number
          suspicious_bot_hits: number
          url_path: string
          user_id: string
          verified_bot_hits: number
        }
        ComputedFields: never
        Insert: {
          bot_hits?: number
          id?: string
          last_seen_at?: string
          referral_hits?: number
          site_id: string
          stat_date: string
          status_2xx?: number
          status_3xx?: number
          status_403?: number
          status_404?: number
          status_5xx?: number
          suspicious_bot_hits?: number
          url_path: string
          user_id: string
          verified_bot_hits?: number
        }
        Update: {
          bot_hits?: number
          id?: string
          last_seen_at?: string
          referral_hits?: number
          site_id?: string
          stat_date?: string
          status_2xx?: number
          status_3xx?: number
          status_403?: number
          status_404?: number
          status_5xx?: number
          suspicious_bot_hits?: number
          url_path?: string
          user_id?: string
          verified_bot_hits?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_traffic_page_stats_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "ai_traffic_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_traffic_site_secrets: {
        Row: {
          api_key_hash: string
          ip_salt: string
          rotated_at: string
          signing_secret: string
          site_id: string
        }
        ComputedFields: never
        Insert: {
          api_key_hash: string
          ip_salt: string
          rotated_at?: string
          signing_secret: string
          site_id: string
        }
        Update: {
          api_key_hash?: string
          ip_salt?: string
          rotated_at?: string
          signing_secret?: string
          site_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_traffic_site_secrets_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: true
            referencedRelation: "ai_traffic_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_traffic_sites: {
        Row: {
          cms_type: string
          collect_js_referrals: boolean
          created_at: string
          domain: string
          events_this_month: number
          id: string
          key_prefix: string
          last_event_at: string | null
          last_heartbeat_at: string | null
          month_reset_at: string
          monthly_event_limit: number
          name: string
          plugin_version: string | null
          public_token: string
          raw_retention_days: number
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cms_type?: string
          collect_js_referrals?: boolean
          created_at?: string
          domain: string
          events_this_month?: number
          id?: string
          key_prefix: string
          last_event_at?: string | null
          last_heartbeat_at?: string | null
          month_reset_at?: string
          monthly_event_limit?: number
          name: string
          plugin_version?: string | null
          public_token: string
          raw_retention_days?: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cms_type?: string
          collect_js_referrals?: boolean
          created_at?: string
          domain?: string
          events_this_month?: number
          id?: string
          key_prefix?: string
          last_event_at?: string | null
          last_heartbeat_at?: string | null
          month_reset_at?: string
          monthly_event_limit?: number
          name?: string
          plugin_version?: string | null
          public_token?: string
          raw_retention_days?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_traffic_weekly_reports: {
        Row: {
          created_at: string
          id: string
          metrics_snapshot: NonNullable<Json>
          model_id: string | null
          report_json: NonNullable<Json>
          site_id: string
          updated_at: string
          user_id: string
          week_end: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          metrics_snapshot?: NonNullable<Json>
          model_id?: string | null
          report_json: NonNullable<Json>
          site_id: string
          updated_at?: string
          user_id: string
          week_end: string
          week_start: string
        }
        Update: {
          created_at?: string
          id?: string
          metrics_snapshot?: NonNullable<Json>
          model_id?: string | null
          report_json?: NonNullable<Json>
          site_id?: string
          updated_at?: string
          user_id?: string
          week_end?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_traffic_weekly_reports_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "ai_traffic_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      analyses: {
        Row: {
          ai_context: string | null
          cluster_mode: boolean | null
          cluster_results: Json | null
          competitors: string[] | null
          created_at: string
          entities: Json | null
          id: string
          is_stealth_applied: boolean | null
          page_type: string | null
          progress: Json | null
          project_id: string
          region: string
          sge_data: Json | null
          share_token: string | null
          status: string
          updated_at: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_context?: string | null
          cluster_mode?: boolean | null
          cluster_results?: Json | null
          competitors?: string[] | null
          created_at?: string
          entities?: Json | null
          id?: string
          is_stealth_applied?: boolean | null
          page_type?: string | null
          progress?: Json | null
          project_id: string
          region?: string
          sge_data?: Json | null
          share_token?: string | null
          status?: string
          updated_at?: string
          url: string
          user_id: string
        }
        Update: {
          ai_context?: string | null
          cluster_mode?: boolean | null
          cluster_results?: Json | null
          competitors?: string[] | null
          created_at?: string
          entities?: Json | null
          id?: string
          is_stealth_applied?: boolean | null
          page_type?: string | null
          progress?: Json | null
          project_id?: string
          region?: string
          sge_data?: Json | null
          share_token?: string | null
          status?: string
          updated_at?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "analyses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      analysis_results: {
        Row: {
          analysis_id: string
          created_at: string
          id: string
          modules: Json | null
          quick_wins: Json | null
          scores: Json | null
          tab_data: Json | null
        }
        ComputedFields: never
        Insert: {
          analysis_id: string
          created_at?: string
          id?: string
          modules?: Json | null
          quick_wins?: Json | null
          scores?: Json | null
          tab_data?: Json | null
        }
        Update: {
          analysis_id?: string
          created_at?: string
          id?: string
          modules?: Json | null
          quick_wins?: Json | null
          scores?: Json | null
          tab_data?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "analysis_results_analysis_id_fkey"
            columns: ["analysis_id"]
            isOneToOne: false
            referencedRelation: "analyses"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_checks: {
        Row: {
          audit_date: string
          check_name: string
          check_number: string
          check_type: string
          comment: string | null
          created_at: string
          difficulty: string
          external_url: string | null
          id: string
          importance: string
          job_id: string | null
          result: string
          section: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          audit_date?: string
          check_name: string
          check_number: string
          check_type?: string
          comment?: string | null
          created_at?: string
          difficulty?: string
          external_url?: string | null
          id?: string
          importance?: string
          job_id?: string | null
          result?: string
          section?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          audit_date?: string
          check_name?: string
          check_number?: string
          check_type?: string
          comment?: string | null
          created_at?: string
          difficulty?: string
          external_url?: string | null
          id?: string
          importance?: string
          job_id?: string | null
          result?: string
          section?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_checks_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "crawl_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_url_errors: {
        Row: {
          audit_check_id: string
          created_at: string
          error_detail: string | null
          id: string
          url: string
        }
        ComputedFields: never
        Insert: {
          audit_check_id: string
          created_at?: string
          error_detail?: string | null
          id?: string
          url?: string
        }
        Update: {
          audit_check_id?: string
          created_at?: string
          error_detail?: string | null
          id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_url_errors_audit_check_id_fkey"
            columns: ["audit_check_id"]
            isOneToOne: false
            referencedRelation: "audit_checks"
            referencedColumns: ["id"]
          },
        ]
      }
      beta_feedback: {
        Row: {
          created_at: string
          id: string
          kind: string
          message: string
          page_url: string | null
          status: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          message: string
          page_url?: string | null
          status?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          message?: string
          page_url?: string | null
          status?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      blog_topics: {
        Row: {
          blog_score: number
          competition_level: string | null
          created_at: string
          data_source: string
          id: string
          intent: string
          job_id: string
          keyword: string
          keyword_difficulty: number | null
          serp_checked: boolean
          serp_urls: NonNullable<Json>
          strong_count: number | null
          traffic_potential: number
          word_count: number
          ws_frequency: number
        }
        ComputedFields: never
        Insert: {
          blog_score?: number
          competition_level?: string | null
          created_at?: string
          data_source?: string
          id?: string
          intent?: string
          job_id: string
          keyword: string
          keyword_difficulty?: number | null
          serp_checked?: boolean
          serp_urls?: NonNullable<Json>
          strong_count?: number | null
          traffic_potential?: number
          word_count?: number
          ws_frequency?: number
        }
        Update: {
          blog_score?: number
          competition_level?: string | null
          created_at?: string
          data_source?: string
          id?: string
          intent?: string
          job_id?: string
          keyword?: string
          keyword_difficulty?: number | null
          serp_checked?: boolean
          serp_urls?: NonNullable<Json>
          strong_count?: number | null
          traffic_potential?: number
          word_count?: number
          ws_frequency?: number
        }
        Relationships: [
          {
            foreignKeyName: "blog_topics_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "blog_topics_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_topics_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          dataforseo_cost: number
          error_message: string | null
          id: string
          input_region: string
          input_topic: string
          progress: number
          project_id: string | null
          serp_checked: number
          serp_total: number
          status: string
          topic_count: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          dataforseo_cost?: number
          error_message?: string | null
          id?: string
          input_region?: string
          input_topic?: string
          progress?: number
          project_id?: string | null
          serp_checked?: number
          serp_total?: number
          status?: string
          topic_count?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          dataforseo_cost?: number
          error_message?: string | null
          id?: string
          input_region?: string
          input_topic?: string
          progress?: number
          project_id?: string | null
          serp_checked?: number
          serp_total?: number
          status?: string
          topic_count?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      competitor_analyses: {
        Row: {
          ai_markdown: string | null
          created_at: string
          file_name: string | null
          id: string
          name: string
          payload: NonNullable<Json>
          project_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_markdown?: string | null
          created_at?: string
          file_name?: string | null
          id?: string
          name?: string
          payload?: NonNullable<Json>
          project_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_markdown?: string | null
          created_at?: string
          file_name?: string | null
          id?: string
          name?: string
          payload?: NonNullable<Json>
          project_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "competitor_analyses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      copilot_messages: {
        Row: {
          card_name: string | null
          created_at: string
          id: string
          intent: string | null
          role: string
          session_id: string
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_name?: string | null
          created_at?: string
          id?: string
          intent?: string | null
          role: string
          session_id: string
          text?: string
          user_id: string
        }
        Update: {
          card_name?: string | null
          created_at?: string
          id?: string
          intent?: string | null
          role?: string
          session_id?: string
          text?: string
          user_id?: string
        }
        Relationships: []
      }
      crawl_issues: {
        Row: {
          code: string
          created_at: string
          details: Json | null
          id: string
          job_id: string
          message: string | null
          page_url: string | null
          severity: string
          type: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          details?: Json | null
          id?: string
          job_id: string
          message?: string | null
          page_url?: string | null
          severity?: string
          type?: string
        }
        Update: {
          code?: string
          created_at?: string
          details?: Json | null
          id?: string
          job_id?: string
          message?: string | null
          page_url?: string | null
          severity?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "crawl_issues_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "crawl_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      crawl_jobs: {
        Row: {
          created_at: string
          domain: string
          error_message: string | null
          finished_at: string | null
          id: string
          options: NonNullable<Json>
          progress: number
          started_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          options?: NonNullable<Json>
          progress?: number
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          domain?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          options?: NonNullable<Json>
          progress?: number
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      crawl_pages: {
        Row: {
          canonical: string | null
          created_at: string
          depth: number | null
          description: string | null
          h1: string | null
          id: string
          is_indexed: boolean | null
          job_id: string
          load_time_ms: number | null
          status_code: number | null
          title: string | null
          url: string
          word_count: number | null
        }
        ComputedFields: never
        Insert: {
          canonical?: string | null
          created_at?: string
          depth?: number | null
          description?: string | null
          h1?: string | null
          id?: string
          is_indexed?: boolean | null
          job_id: string
          load_time_ms?: number | null
          status_code?: number | null
          title?: string | null
          url: string
          word_count?: number | null
        }
        Update: {
          canonical?: string | null
          created_at?: string
          depth?: number | null
          description?: string | null
          h1?: string | null
          id?: string
          is_indexed?: boolean | null
          job_id?: string
          load_time_ms?: number | null
          status_code?: number | null
          title?: string | null
          url?: string
          word_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "crawl_pages_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "crawl_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      crawl_stats: {
        Row: {
          avg_load_time_ms: number
          critical_count: number
          info_count: number
          job_id: string
          score: number
          total_issues: number
          total_pages: number
          updated_at: string
          warning_count: number
        }
        ComputedFields: never
        Insert: {
          avg_load_time_ms?: number
          critical_count?: number
          info_count?: number
          job_id: string
          score?: number
          total_issues?: number
          total_pages?: number
          updated_at?: string
          warning_count?: number
        }
        Update: {
          avg_load_time_ms?: number
          critical_count?: number
          info_count?: number
          job_id?: string
          score?: number
          total_issues?: number
          total_pages?: number
          updated_at?: string
          warning_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "crawl_stats_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "crawl_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      intent_checks: {
        Row: {
          ai_markdown: string | null
          city: string
          created_at: string
          depth: number
          id: string
          name: string
          project_id: string | null
          queries: string[]
          results: NonNullable<Json>
          search_engine: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_markdown?: string | null
          city?: string
          created_at?: string
          depth?: number
          id?: string
          name?: string
          project_id?: string | null
          queries?: string[]
          results?: NonNullable<Json>
          search_engine?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_markdown?: string | null
          city?: string
          created_at?: string
          depth?: number
          id?: string
          name?: string
          project_id?: string | null
          queries?: string[]
          results?: NonNullable<Json>
          search_engine?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      intent_results: {
        Row: {
          check_id: string
          created_at: string
          domain: string
          engine: string
          id: string
          page_type: string | null
          position: number
          query: string
          site_type: string
          snippet: string | null
          title: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          check_id: string
          created_at?: string
          domain?: string
          engine?: string
          id?: string
          page_type?: string | null
          position: number
          query: string
          site_type?: string
          snippet?: string | null
          title?: string | null
          url: string
        }
        Update: {
          check_id?: string
          created_at?: string
          domain?: string
          engine?: string
          id?: string
          page_type?: string | null
          position?: number
          query?: string
          site_type?: string
          snippet?: string | null
          title?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "intent_results_check_id_fkey"
            columns: ["check_id"]
            isOneToOne: false
            referencedRelation: "intent_checks"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_link_audit_parts: {
        Row: {
          audit_id: string
          created_at: string
          id: string
          idx: number
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          audit_id: string
          created_at?: string
          id?: string
          idx: number
          payload: NonNullable<Json>
        }
        Update: {
          audit_id?: string
          created_at?: string
          id?: string
          idx?: number
          payload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "internal_link_audit_parts_audit_id_fkey"
            columns: ["audit_id"]
            isOneToOne: false
            referencedRelation: "internal_link_audits"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_link_audits: {
        Row: {
          ai_report: Json | null
          created_at: string
          created_by: string
          id: string
          project_id: string
          results: NonNullable<Json>
          settings: NonNullable<Json>
          source_note: string | null
          status: string
          summary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          ai_report?: Json | null
          created_at?: string
          created_by: string
          id?: string
          project_id: string
          results?: NonNullable<Json>
          settings?: NonNullable<Json>
          source_note?: string | null
          status?: string
          summary?: NonNullable<Json>
        }
        Update: {
          ai_report?: Json | null
          created_at?: string
          created_by?: string
          id?: string
          project_id?: string
          results?: NonNullable<Json>
          settings?: NonNullable<Json>
          source_note?: string | null
          status?: string
          summary?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "internal_link_audits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_link_rules: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          project_id: string
          regex: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          project_id: string
          regex: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          project_id?: string
          regex?: string
        }
        Relationships: [
          {
            foreignKeyName: "internal_link_rules_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      kb_chunks: {
        Row: {
          chunk_index: number
          content: string
          created_at: string
          document_id: string
          heading: string | null
          id: string
          tsv: unknown
        }
        ComputedFields: never
        Insert: {
          chunk_index: number
          content: string
          created_at?: string
          document_id: string
          heading?: string | null
          id?: string
          tsv?: never
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string
          document_id?: string
          heading?: string | null
          id?: string
          tsv?: never
        }
        Relationships: [
          {
            foreignKeyName: "kb_chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "kb_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      kb_documents: {
        Row: {
          author: string | null
          created_at: string
          created_by: string | null
          id: string
          source_type: string
          storage_path: string | null
          title: string
          total_chunks: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          source_type?: string
          storage_path?: string | null
          title: string
          total_chunks?: number
          updated_at?: string
        }
        Update: {
          author?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          source_type?: string
          storage_path?: string | null
          title?: string
          total_chunks?: number
          updated_at?: string
        }
        Relationships: []
      }
      knowledge_documents: {
        Row: {
          content: string
          content_hash: string
          doc_type: string
          generated_at: string
          id: string
          meta: NonNullable<Json>
          profile_id: string
          updated_at: string
          user_id: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          content: string
          content_hash: string
          doc_type: string
          generated_at?: string
          id?: string
          meta?: NonNullable<Json>
          profile_id: string
          updated_at?: string
          user_id: string
          version_number?: number
        }
        Update: {
          content?: string
          content_hash?: string
          doc_type?: string
          generated_at?: string
          id?: string
          meta?: NonNullable<Json>
          profile_id?: string
          updated_at?: string
          user_id?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_documents_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "knowledge_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_entities: {
        Row: {
          alt_names: string[]
          brand_name: string
          created_at: string
          description: string
          en_variants: string[]
          entity_type: string
          geography: string
          id: string
          industry: string
          official_name: string
          official_url: string
          profile_id: string
          role: string
          ru_variants: string[]
          social_links: NonNullable<Json>
          sort_order: number
          transliteration: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alt_names?: string[]
          brand_name?: string
          created_at?: string
          description?: string
          en_variants?: string[]
          entity_type?: string
          geography?: string
          id?: string
          industry?: string
          official_name: string
          official_url?: string
          profile_id: string
          role?: string
          ru_variants?: string[]
          social_links?: NonNullable<Json>
          sort_order?: number
          transliteration?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          alt_names?: string[]
          brand_name?: string
          created_at?: string
          description?: string
          en_variants?: string[]
          entity_type?: string
          geography?: string
          id?: string
          industry?: string
          official_name?: string
          official_url?: string
          profile_id?: string
          role?: string
          ru_variants?: string[]
          social_links?: NonNullable<Json>
          sort_order?: number
          transliteration?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_entities_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "knowledge_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_facts: {
        Row: {
          category: string
          comment: string
          confirmed_at: string | null
          created_at: string
          id: string
          last_updated_at: string
          profile_id: string
          source_id: string | null
          source_name: string
          source_url: string
          statement: string
          updated_at: string
          user_id: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          comment?: string
          confirmed_at?: string | null
          created_at?: string
          id?: string
          last_updated_at?: string
          profile_id: string
          source_id?: string | null
          source_name?: string
          source_url?: string
          statement: string
          updated_at?: string
          user_id: string
          verification_status?: string
        }
        Update: {
          category?: string
          comment?: string
          confirmed_at?: string | null
          created_at?: string
          id?: string
          last_updated_at?: string
          profile_id?: string
          source_id?: string | null
          source_name?: string
          source_url?: string
          statement?: string
          updated_at?: string
          user_id?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_facts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "knowledge_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_facts_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "knowledge_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_faqs: {
        Row: {
          answer: string
          created_at: string
          id: string
          is_ai_generated: boolean
          profile_id: string
          question: string
          sort_order: number
          source_urls: string[]
          topic_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          id?: string
          is_ai_generated?: boolean
          profile_id: string
          question: string
          sort_order?: number
          source_urls?: string[]
          topic_key?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answer?: string
          created_at?: string
          id?: string
          is_ai_generated?: boolean
          profile_id?: string
          question?: string
          sort_order?: number
          source_urls?: string[]
          topic_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_faqs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "knowledge_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_products: {
        Row: {
          created_at: string
          description: string
          id: string
          is_category: boolean
          name: string
          page_url: string
          parent_id: string | null
          price_text: string
          profile_id: string
          purpose: string
          sort_order: number
          specs: NonNullable<Json>
          tech_params: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_category?: boolean
          name: string
          page_url?: string
          parent_id?: string | null
          price_text?: string
          profile_id: string
          purpose?: string
          sort_order?: number
          specs?: NonNullable<Json>
          tech_params?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_category?: boolean
          name?: string
          page_url?: string
          parent_id?: string | null
          price_text?: string
          profile_id?: string
          purpose?: string
          sort_order?: number
          specs?: NonNullable<Json>
          tech_params?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_products_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "knowledge_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_products_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "knowledge_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_profiles: {
        Row: {
          business: NonNullable<Json>
          company_brand: NonNullable<Json>
          created_at: string
          current_version: number
          disambiguation: NonNullable<Json>
          domain: string
          expertise: NonNullable<Json>
          geography: NonNullable<Json>
          id: string
          identity: NonNullable<Json>
          last_analyzed_at: string | null
          name: string
          pending_proposals: NonNullable<Json>
          project_id: string | null
          publication_status: string
          site_url: string
          status: string
          technical: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business?: NonNullable<Json>
          company_brand?: NonNullable<Json>
          created_at?: string
          current_version?: number
          disambiguation?: NonNullable<Json>
          domain?: string
          expertise?: NonNullable<Json>
          geography?: NonNullable<Json>
          id?: string
          identity?: NonNullable<Json>
          last_analyzed_at?: string | null
          name: string
          pending_proposals?: NonNullable<Json>
          project_id?: string | null
          publication_status?: string
          site_url?: string
          status?: string
          technical?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          business?: NonNullable<Json>
          company_brand?: NonNullable<Json>
          created_at?: string
          current_version?: number
          disambiguation?: NonNullable<Json>
          domain?: string
          expertise?: NonNullable<Json>
          geography?: NonNullable<Json>
          id?: string
          identity?: NonNullable<Json>
          last_analyzed_at?: string | null
          name?: string
          pending_proposals?: NonNullable<Json>
          project_id?: string | null
          publication_status?: string
          site_url?: string
          status?: string
          technical?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_profiles_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_services: {
        Row: {
          created_at: string
          description: string
          id: string
          is_category: boolean
          name: string
          page_url: string
          parent_id: string | null
          price_text: string
          profile_id: string
          purpose: string
          sort_order: number
          specs: NonNullable<Json>
          tech_params: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_category?: boolean
          name: string
          page_url?: string
          parent_id?: string | null
          price_text?: string
          profile_id: string
          purpose?: string
          sort_order?: number
          specs?: NonNullable<Json>
          tech_params?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_category?: boolean
          name?: string
          page_url?: string
          parent_id?: string | null
          price_text?: string
          profile_id?: string
          purpose?: string
          sort_order?: number
          specs?: NonNullable<Json>
          tech_params?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_services_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "knowledge_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_services_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "knowledge_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_sources: {
        Row: {
          created_at: string
          description: string
          discovered_at: string
          freshness_status: string
          id: string
          profile_id: string
          source_type: string
          title: string
          updated_at: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          discovered_at?: string
          freshness_status?: string
          id?: string
          profile_id: string
          source_type?: string
          title?: string
          updated_at?: string
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          discovered_at?: string
          freshness_status?: string
          id?: string
          profile_id?: string
          source_type?: string
          title?: string
          updated_at?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_sources_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "knowledge_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_versions: {
        Row: {
          author_email: string
          change_summary: string
          created_at: string
          id: string
          profile_id: string
          snapshot: NonNullable<Json>
          user_id: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          author_email?: string
          change_summary?: string
          created_at?: string
          id?: string
          profile_id: string
          snapshot?: NonNullable<Json>
          user_id: string
          version_number: number
        }
        Update: {
          author_email?: string
          change_summary?: string
          created_at?: string
          id?: string
          profile_id?: string
          snapshot?: NonNullable<Json>
          user_id?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_versions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "knowledge_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      link_audits: {
        Row: {
          ai_markdown: string | null
          created_at: string
          id: string
          name: string
          payload: NonNullable<Json>
          project_id: string
          sites: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_markdown?: string | null
          created_at?: string
          id?: string
          name?: string
          payload?: NonNullable<Json>
          project_id: string
          sites?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_markdown?: string | null
          created_at?: string
          id?: string
          name?: string
          payload?: NonNullable<Json>
          project_id?: string
          sites?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "link_audits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      link_profile: {
        Row: {
          acceptor_url: string
          anchor: string
          cost: number
          created_at: string
          donor_url: string
          id: string
          last_checked_at: string | null
          last_error: string | null
          last_status_code: number | null
          placed_at: string | null
          status: string
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acceptor_url: string
          anchor?: string
          cost?: number
          created_at?: string
          donor_url: string
          id?: string
          last_checked_at?: string | null
          last_error?: string | null
          last_status_code?: number | null
          placed_at?: string | null
          status?: string
          type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          acceptor_url?: string
          anchor?: string
          cost?: number
          created_at?: string
          donor_url?: string
          id?: string
          last_checked_at?: string | null
          last_error?: string | null
          last_status_code?: number | null
          placed_at?: string | null
          status?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      module_analyses: {
        Row: {
          created_at: string
          evidence: NonNullable<Json>
          form: NonNullable<Json>
          geo: string | null
          id: string
          module_id: string
          niche: string
          report: NonNullable<Json>
          site: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evidence?: NonNullable<Json>
          form?: NonNullable<Json>
          geo?: string | null
          id?: string
          module_id: string
          niche?: string
          report?: NonNullable<Json>
          site?: string | null
          title?: string
          user_id: string
        }
        Update: {
          created_at?: string
          evidence?: NonNullable<Json>
          form?: NonNullable<Json>
          geo?: string | null
          id?: string
          module_id?: string
          niche?: string
          report?: NonNullable<Json>
          site?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          message: string
          metadata: Json | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          metadata?: Json | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          metadata?: Json | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      pdf_templates: {
        Row: {
          accent_color: string
          company_name: string | null
          created_at: string
          enabled_sections: NonNullable<Json>
          font_family: string
          font_sizes: NonNullable<Json>
          id: string
          is_active: boolean
          logo_url: string | null
          margins: NonNullable<Json>
          name: string
          primary_color: string
          section_order: NonNullable<Json>
          theme: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          company_name?: string | null
          created_at?: string
          enabled_sections?: NonNullable<Json>
          font_family?: string
          font_sizes?: NonNullable<Json>
          id?: string
          is_active?: boolean
          logo_url?: string | null
          margins?: NonNullable<Json>
          name?: string
          primary_color?: string
          section_order?: NonNullable<Json>
          theme?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          accent_color?: string
          company_name?: string | null
          created_at?: string
          enabled_sections?: NonNullable<Json>
          font_family?: string
          font_sizes?: NonNullable<Json>
          id?: string
          is_active?: boolean
          logo_url?: string | null
          margins?: NonNullable<Json>
          name?: string
          primary_color?: string
          section_order?: NonNullable<Json>
          theme?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      product_visibility_studies: {
        Row: {
          ai: Json | null
          ai_error: string | null
          ai_status: string
          created_at: string
          domain: string
          id: string
          issues: NonNullable<Json>
          metrics: Json | null
          period_end: string | null
          period_label: string
          period_start: string | null
          project_id: string | null
          regions: string
          report_settings: NonNullable<Json>
          sources: NonNullable<Json>
          specialist_comment: string
          status: string
          tasks: NonNullable<Json>
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai?: Json | null
          ai_error?: string | null
          ai_status?: string
          created_at?: string
          domain: string
          id?: string
          issues?: NonNullable<Json>
          metrics?: Json | null
          period_end?: string | null
          period_label?: string
          period_start?: string | null
          project_id?: string | null
          regions?: string
          report_settings?: NonNullable<Json>
          sources?: NonNullable<Json>
          specialist_comment?: string
          status?: string
          tasks?: NonNullable<Json>
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          ai?: Json | null
          ai_error?: string | null
          ai_status?: string
          created_at?: string
          domain?: string
          id?: string
          issues?: NonNullable<Json>
          metrics?: Json | null
          period_end?: string | null
          period_label?: string
          period_start?: string | null
          project_id?: string | null
          regions?: string
          report_settings?: NonNullable<Json>
          sources?: NonNullable<Json>
          specialist_comment?: string
          status?: string
          tasks?: NonNullable<Json>
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_visibility_studies_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          company_name: string | null
          created_at: string
          credits: number
          display_name: string | null
          email: string | null
          id: string
          is_approved: boolean
          logo_url: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_name?: string | null
          created_at?: string
          credits?: number
          display_name?: string | null
          email?: string | null
          id?: string
          is_approved?: boolean
          logo_url?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          company_name?: string | null
          created_at?: string
          credits?: number
          display_name?: string | null
          email?: string | null
          id?: string
          is_approved?: boolean
          logo_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          created_at: string
          domain: string | null
          gsc_connected: boolean
          gsc_site_url: string | null
          id: string
          name: string
          updated_at: string
          user_id: string
          yandex_connected: boolean
          yandex_host: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain?: string | null
          gsc_connected?: boolean
          gsc_site_url?: string | null
          id?: string
          name: string
          updated_at?: string
          user_id: string
          yandex_connected?: boolean
          yandex_host?: string | null
        }
        Update: {
          created_at?: string
          domain?: string | null
          gsc_connected?: boolean
          gsc_site_url?: string | null
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
          yandex_connected?: boolean
          yandex_host?: string | null
        }
        Relationships: []
      }
      radar_analysis_runs: {
        Row: {
          completed_at: string | null
          completed_prompts: number
          created_at: string
          current_model: string | null
          current_prompt_text: string | null
          error_message: string | null
          id: string
          project_id: string
          started_at: string
          status: string
          total_prompts: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completed_prompts?: number
          created_at?: string
          current_model?: string | null
          current_prompt_text?: string | null
          error_message?: string | null
          id?: string
          project_id: string
          started_at?: string
          status?: string
          total_prompts?: number
          user_id: string
        }
        Update: {
          completed_at?: string | null
          completed_prompts?: number
          created_at?: string
          current_model?: string | null
          current_prompt_text?: string | null
          error_message?: string | null
          id?: string
          project_id?: string
          started_at?: string
          status?: string
          total_prompts?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_analysis_runs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "radar_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_browser_batches: {
        Row: {
          completed_at: string | null
          created_at: string
          error_message: string | null
          id: string
          max_cost_per_check: number
          project_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          max_cost_per_check?: number
          project_id: string
          status?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          max_cost_per_check?: number
          project_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_browser_batches_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "radar_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_browser_checks: {
        Row: {
          answer_text: string | null
          answer_url: string | null
          batch_id: string
          brand_mentioned: boolean | null
          checked_at: string | null
          competitor_domains: string[]
          created_at: string
          domain_linked: boolean | null
          error_message: string | null
          evidence_files: NonNullable<Json>
          id: string
          model_cost_usd: number | null
          platform: string
          provider_run_id: string | null
          provider_session_id: string | null
          provider_workspace_id: string | null
          query_text: string
          sequence: number
          sources: NonNullable<Json>
          started_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer_text?: string | null
          answer_url?: string | null
          batch_id: string
          brand_mentioned?: boolean | null
          checked_at?: string | null
          competitor_domains?: string[]
          created_at?: string
          domain_linked?: boolean | null
          error_message?: string | null
          evidence_files?: NonNullable<Json>
          id?: string
          model_cost_usd?: number | null
          platform: string
          provider_run_id?: string | null
          provider_session_id?: string | null
          provider_workspace_id?: string | null
          query_text: string
          sequence: number
          sources?: NonNullable<Json>
          started_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          answer_text?: string | null
          answer_url?: string | null
          batch_id?: string
          brand_mentioned?: boolean | null
          checked_at?: string | null
          competitor_domains?: string[]
          created_at?: string
          domain_linked?: boolean | null
          error_message?: string | null
          evidence_files?: NonNullable<Json>
          id?: string
          model_cost_usd?: number | null
          platform?: string
          provider_run_id?: string | null
          provider_session_id?: string | null
          provider_workspace_id?: string | null
          query_text?: string
          sequence?: number
          sources?: NonNullable<Json>
          started_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_browser_checks_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "radar_browser_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_keywords: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          is_branded_query: boolean
          keyword: string
          last_checked_at: string | null
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_branded_query?: boolean
          keyword: string
          last_checked_at?: string | null
          project_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_branded_query?: boolean
          keyword?: string
          last_checked_at?: string | null
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_keywords_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "radar_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_projects: {
        Row: {
          brand_name: string
          created_at: string
          data_nuggets: string[]
          domain: string
          id: string
          language: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brand_name: string
          created_at?: string
          data_nuggets?: string[]
          domain: string
          id?: string
          language?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          brand_name?: string
          created_at?: string
          data_nuggets?: string[]
          domain?: string
          id?: string
          language?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      radar_prompt_groups: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          project_id: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          project_id: string
          sort_order?: number
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          project_id?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_prompt_groups_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "radar_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_prompts: {
        Row: {
          created_at: string
          group_id: string | null
          id: string
          project_id: string
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id?: string | null
          id?: string
          project_id: string
          text: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string | null
          id?: string
          project_id?: string
          text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_prompts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "radar_prompt_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "radar_prompts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "radar_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_results: {
        Row: {
          ai_response_text: string | null
          brand_mentioned: boolean
          checked_at: string
          competitor_domains: string[]
          domain_linked: boolean
          id: string
          is_brand_found: boolean
          is_branded_query: boolean
          keyword_id: string | null
          matched_snippets: string[]
          model: string
          prompt_id: string | null
          run_id: string | null
          sentiment: string | null
          sources: NonNullable<Json>
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_response_text?: string | null
          brand_mentioned?: boolean
          checked_at?: string
          competitor_domains?: string[]
          domain_linked?: boolean
          id?: string
          is_brand_found?: boolean
          is_branded_query?: boolean
          keyword_id?: string | null
          matched_snippets?: string[]
          model: string
          prompt_id?: string | null
          run_id?: string | null
          sentiment?: string | null
          sources?: NonNullable<Json>
          status?: string
          user_id: string
        }
        Update: {
          ai_response_text?: string | null
          brand_mentioned?: boolean
          checked_at?: string
          competitor_domains?: string[]
          domain_linked?: boolean
          id?: string
          is_brand_found?: boolean
          is_branded_query?: boolean
          keyword_id?: string | null
          matched_snippets?: string[]
          model?: string
          prompt_id?: string | null
          run_id?: string | null
          sentiment?: string | null
          sources?: NonNullable<Json>
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_results_keyword_id_fkey"
            columns: ["keyword_id"]
            isOneToOne: false
            referencedRelation: "radar_keywords"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "radar_results_prompt_id_fkey"
            columns: ["prompt_id"]
            isOneToOne: false
            referencedRelation: "radar_prompts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "radar_results_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "radar_analysis_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      schema_audits: {
        Row: {
          ai_recommendations: NonNullable<Json>
          created_at: string
          domain: string
          error_message: string | null
          errors_count: number
          found_schemas_count: number
          generated_code: NonNullable<Json>
          id: string
          issues: NonNullable<Json>
          overall_score: number
          page_type: string
          project_id: string | null
          schemas_data: NonNullable<Json>
          status: string
          updated_at: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_recommendations?: NonNullable<Json>
          created_at?: string
          domain?: string
          error_message?: string | null
          errors_count?: number
          found_schemas_count?: number
          generated_code?: NonNullable<Json>
          id?: string
          issues?: NonNullable<Json>
          overall_score?: number
          page_type?: string
          project_id?: string | null
          schemas_data?: NonNullable<Json>
          status?: string
          updated_at?: string
          url: string
          user_id: string
        }
        Update: {
          ai_recommendations?: NonNullable<Json>
          created_at?: string
          domain?: string
          error_message?: string | null
          errors_count?: number
          found_schemas_count?: number
          generated_code?: NonNullable<Json>
          id?: string
          issues?: NonNullable<Json>
          overall_score?: number
          page_type?: string
          project_id?: string | null
          schemas_data?: NonNullable<Json>
          status?: string
          updated_at?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      semantic_clusters: {
        Row: {
          avg_score: number
          cluster_index: number
          id: string
          job_id: string
          keyword_count: number
          name: string
          type: string
        }
        ComputedFields: never
        Insert: {
          avg_score?: number
          cluster_index: number
          id?: string
          job_id: string
          keyword_count?: number
          name?: string
          type?: string
        }
        Update: {
          avg_score?: number
          cluster_index?: number
          id?: string
          job_id?: string
          keyword_count?: number
          name?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "semantic_clusters_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "semantic_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      semantic_cores: {
        Row: {
          clusters: NonNullable<Json>
          created_at: string
          id: string
          keywords: NonNullable<Json>
          name: string
          project_id: string | null
          region: string
          search_engine: string
          seed_keywords: string[]
          topic: string
          updated_at: string
          user_id: string
          wordstat_mode: string
        }
        ComputedFields: never
        Insert: {
          clusters?: NonNullable<Json>
          created_at?: string
          id?: string
          keywords?: NonNullable<Json>
          name?: string
          project_id?: string | null
          region?: string
          search_engine?: string
          seed_keywords?: string[]
          topic?: string
          updated_at?: string
          user_id: string
          wordstat_mode?: string
        }
        Update: {
          clusters?: NonNullable<Json>
          created_at?: string
          id?: string
          keywords?: NonNullable<Json>
          name?: string
          project_id?: string | null
          region?: string
          search_engine?: string
          seed_keywords?: string[]
          topic?: string
          updated_at?: string
          user_id?: string
          wordstat_mode?: string
        }
        Relationships: []
      }
      semantic_jobs: {
        Row: {
          cluster_count: number
          completed_at: string | null
          created_at: string
          dataforseo_cost: number
          enabled_sources: string[]
          error_message: string | null
          id: string
          input_engine: string
          input_region: string
          input_seeds: string[]
          input_stop_words: string[]
          input_topic: string
          keyword_count: number
          progress: number
          project_id: string | null
          source_breakdown: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cluster_count?: number
          completed_at?: string | null
          created_at?: string
          dataforseo_cost?: number
          enabled_sources?: string[]
          error_message?: string | null
          id?: string
          input_engine?: string
          input_region?: string
          input_seeds?: string[]
          input_stop_words?: string[]
          input_topic?: string
          keyword_count?: number
          progress?: number
          project_id?: string | null
          source_breakdown?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cluster_count?: number
          completed_at?: string | null
          created_at?: string
          dataforseo_cost?: number
          enabled_sources?: string[]
          error_message?: string | null
          id?: string
          input_engine?: string
          input_region?: string
          input_seeds?: string[]
          input_stop_words?: string[]
          input_topic?: string
          keyword_count?: number
          progress?: number
          project_id?: string | null
          source_breakdown?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      semantic_keywords: {
        Row: {
          cluster_id: number | null
          cluster_name: string | null
          created_at: string
          data_source: string
          exact_frequency: number
          id: string
          included: boolean
          intent: string
          job_id: string
          keyword: string
          keyword_difficulty: number | null
          score: number
          serp_urls: string[]
          ws_frequency: number
        }
        ComputedFields: never
        Insert: {
          cluster_id?: number | null
          cluster_name?: string | null
          created_at?: string
          data_source?: string
          exact_frequency?: number
          id?: string
          included?: boolean
          intent?: string
          job_id: string
          keyword: string
          keyword_difficulty?: number | null
          score?: number
          serp_urls?: string[]
          ws_frequency?: number
        }
        Update: {
          cluster_id?: number | null
          cluster_name?: string | null
          created_at?: string
          data_source?: string
          exact_frequency?: number
          id?: string
          included?: boolean
          intent?: string
          job_id?: string
          keyword?: string
          keyword_difficulty?: number | null
          score?: number
          serp_urls?: string[]
          ws_frequency?: number
        }
        Relationships: [
          {
            foreignKeyName: "semantic_keywords_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "semantic_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      serp_snapshots: {
        Row: {
          created_at: string
          depth: number
          engine: string
          id: string
          keyword: string
          project_id: string | null
          region: string
          results: NonNullable<Json>
          snapshot_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          depth?: number
          engine?: string
          id?: string
          keyword: string
          project_id?: string | null
          region?: string
          results?: NonNullable<Json>
          snapshot_date?: string
          user_id: string
        }
        Update: {
          created_at?: string
          depth?: number
          engine?: string
          id?: string
          keyword?: string
          project_id?: string | null
          region?: string
          results?: NonNullable<Json>
          snapshot_date?: string
          user_id?: string
        }
        Relationships: []
      }
      site_config: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      staff_resources: {
        Row: {
          content: string | null
          created_at: string
          created_by: string
          description: string | null
          external_url: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          id: string
          kind: string
          mime_type: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          external_url?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          kind?: string
          mime_type?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          content?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          external_url?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          kind?: string
          mime_type?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          id: string
          key_name: string
          key_value: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          key_name: string
          key_value: string
          updated_at?: string
        }
        Update: {
          id?: string
          key_name?: string
          key_value?: string
          updated_at?: string
        }
        Relationships: []
      }
      top_analyses: {
        Row: {
          ai_markdown: string | null
          created_at: string
          file_name: string | null
          id: string
          my_domain: string | null
          name: string
          payload: NonNullable<Json>
          project_id: string
          region: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_markdown?: string | null
          created_at?: string
          file_name?: string | null
          id?: string
          my_domain?: string | null
          name?: string
          payload?: NonNullable<Json>
          project_id: string
          region?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_markdown?: string | null
          created_at?: string
          file_name?: string | null
          id?: string
          my_domain?: string | null
          name?: string
          payload?: NonNullable<Json>
          project_id?: string
          region?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "top_analyses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      yandex_tokens: {
        Row: {
          access_token: string
          created_at: string
          expires_at: string
          refresh_token: string
          updated_at: string
          user_id: string
          yandex_login: string | null
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          expires_at: string
          refresh_token: string
          updated_at?: string
          user_id: string
          yandex_login?: string | null
        }
        Update: {
          access_token?: string
          created_at?: string
          expires_at?: string
          refresh_token?: string
          updated_at?: string
          user_id?: string
          yandex_login?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ai_traffic_apply_batch_aggregates: {
        Args: {
          p_accepted_real: number
          p_daily: Json
          p_pages: Json
          p_plugin_version: string
          p_site_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      claim_next_crawl_job: {
        Args: Record<PropertyKey, never>
        Returns: {
          domain: string
          id: string
          options: Json
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      kb_search: {
        Args: { max_results?: number; q: string }
        Returns: {
          chunk_id: string
          content: string
          document_id: string
          document_title: string
          heading: string
          rank: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user" | "employee" | "intern"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user", "employee", "intern"],
    },
  },
} as const
