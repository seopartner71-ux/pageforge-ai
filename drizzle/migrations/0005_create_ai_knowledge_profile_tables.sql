-- 1. Main AI Knowledge Profiles
CREATE TABLE public.knowledge_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  domain TEXT NOT NULL DEFAULT '',
  site_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  publication_status TEXT NOT NULL DEFAULT 'export_only',
  current_version INTEGER NOT NULL DEFAULT 1,
  identity JSONB NOT NULL DEFAULT '{}'::jsonb,
  company_brand JSONB NOT NULL DEFAULT '{}'::jsonb,
  business JSONB NOT NULL DEFAULT '{}'::jsonb,
  geography JSONB NOT NULL DEFAULT '{}'::jsonb,
  expertise JSONB NOT NULL DEFAULT '{}'::jsonb,
  disambiguation JSONB NOT NULL DEFAULT '{}'::jsonb,
  technical JSONB NOT NULL DEFAULT '{}'::jsonb,
  pending_proposals JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_analyzed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_profiles TO authenticated;
GRANT ALL ON public.knowledge_profiles TO service_role;

ALTER TABLE public.knowledge_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own knowledge_profiles"
  ON public.knowledge_profiles FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_knowledge_profiles_user_id ON public.knowledge_profiles(user_id);
CREATE INDEX idx_knowledge_profiles_project_id ON public.knowledge_profiles(project_id);

-- 2. Additional Entities (brands, legal entities, manufacturers, distributors)
CREATE TABLE public.knowledge_entities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.knowledge_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role TEXT NOT NULL DEFAULT 'brand',
  official_name TEXT NOT NULL,
  brand_name TEXT NOT NULL DEFAULT '',
  alt_names TEXT[] NOT NULL DEFAULT '{}',
  ru_variants TEXT[] NOT NULL DEFAULT '{}',
  en_variants TEXT[] NOT NULL DEFAULT '{}',
  transliteration TEXT NOT NULL DEFAULT '',
  entity_type TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  geography TEXT NOT NULL DEFAULT '',
  official_url TEXT NOT NULL DEFAULT '',
  social_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_entities TO authenticated;
GRANT ALL ON public.knowledge_entities TO service_role;

ALTER TABLE public.knowledge_entities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own knowledge_entities"
  ON public.knowledge_entities FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_knowledge_entities_profile_id ON public.knowledge_entities(profile_id);

-- 3. Products & Nested Categories
CREATE TABLE public.knowledge_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.knowledge_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  parent_id UUID REFERENCES public.knowledge_products(id) ON DELETE CASCADE,
  is_category BOOLEAN NOT NULL DEFAULT false,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  specs JSONB NOT NULL DEFAULT '[]'::jsonb,
  tech_params TEXT NOT NULL DEFAULT '',
  purpose TEXT NOT NULL DEFAULT '',
  price_text TEXT NOT NULL DEFAULT '',
  page_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_products TO authenticated;
GRANT ALL ON public.knowledge_products TO service_role;

ALTER TABLE public.knowledge_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own knowledge_products"
  ON public.knowledge_products FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_knowledge_products_profile_id ON public.knowledge_products(profile_id);

-- 4. Services & Nested Categories
CREATE TABLE public.knowledge_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.knowledge_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  parent_id UUID REFERENCES public.knowledge_services(id) ON DELETE CASCADE,
  is_category BOOLEAN NOT NULL DEFAULT false,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  specs JSONB NOT NULL DEFAULT '[]'::jsonb,
  tech_params TEXT NOT NULL DEFAULT '',
  purpose TEXT NOT NULL DEFAULT '',
  price_text TEXT NOT NULL DEFAULT '',
  page_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_services TO authenticated;
GRANT ALL ON public.knowledge_services TO service_role;

ALTER TABLE public.knowledge_services ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own knowledge_services"
  ON public.knowledge_services FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_knowledge_services_profile_id ON public.knowledge_services(profile_id);

-- 5. Sources & References Registry
CREATE TABLE public.knowledge_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.knowledge_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  url TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'official_site',
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  freshness_status TEXT NOT NULL DEFAULT 'actual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_sources TO authenticated;
GRANT ALL ON public.knowledge_sources TO service_role;

ALTER TABLE public.knowledge_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own knowledge_sources"
  ON public.knowledge_sources FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_knowledge_sources_profile_id ON public.knowledge_sources(profile_id);

-- 6. Verified Facts Registry
CREATE TABLE public.knowledge_facts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.knowledge_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  statement TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Общее',
  source_id UUID REFERENCES public.knowledge_sources(id) ON DELETE SET NULL,
  source_name TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  confirmed_at DATE,
  verification_status TEXT NOT NULL DEFAULT 'needs_review',
  comment TEXT NOT NULL DEFAULT '',
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_facts TO authenticated;
GRANT ALL ON public.knowledge_facts TO service_role;

ALTER TABLE public.knowledge_facts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own knowledge_facts"
  ON public.knowledge_facts FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_knowledge_facts_profile_id ON public.knowledge_facts(profile_id);

-- 7. LLM FAQ
CREATE TABLE public.knowledge_faqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.knowledge_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  topic_key TEXT NOT NULL DEFAULT 'custom',
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  source_urls TEXT[] NOT NULL DEFAULT '{}',
  is_ai_generated BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_faqs TO authenticated;
GRANT ALL ON public.knowledge_faqs TO service_role;

ALTER TABLE public.knowledge_faqs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own knowledge_faqs"
  ON public.knowledge_faqs FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_knowledge_faqs_profile_id ON public.knowledge_faqs(profile_id);

-- 8. Version Snapshots
CREATE TABLE public.knowledge_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.knowledge_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  version_number INTEGER NOT NULL,
  change_summary TEXT NOT NULL DEFAULT '',
  author_email TEXT NOT NULL DEFAULT '',
  snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (profile_id, version_number)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_versions TO authenticated;
GRANT ALL ON public.knowledge_versions TO service_role;

ALTER TABLE public.knowledge_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own knowledge_versions"
  ON public.knowledge_versions FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_knowledge_versions_profile_id ON public.knowledge_versions(profile_id, version_number DESC);

-- 9. Generated Documents (single-source-of-truth snapshots)
CREATE TABLE public.knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.knowledge_profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  version_number INTEGER NOT NULL DEFAULT 1,
  doc_type TEXT NOT NULL,
  content TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (profile_id, doc_type)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_documents TO authenticated;
GRANT ALL ON public.knowledge_documents TO service_role;

ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own knowledge_documents"
  ON public.knowledge_documents FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_knowledge_documents_profile_id ON public.knowledge_documents(profile_id);