-- =====================================================================
-- NEXUS ULTIMATE – Supabase PostgreSQL & Row Level Security (RLS) Şeması
-- Bu dosyayı Supabase Dashboard -> SQL Editor içinde çalıştırın.
-- =====================================================================

-- 1. Ortak Kayıt Tablosu (Tüm NEXUS store'ları için birleşik, JSONB tabanlı esnek yapı)
CREATE TABLE IF NOT EXISTS public.nexus_records (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  store_name TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, store_name, id)
);

CREATE INDEX IF NOT EXISTS idx_nexus_records_user_store
  ON public.nexus_records (user_id, store_name);

CREATE INDEX IF NOT EXISTS idx_nexus_records_updated
  ON public.nexus_records (updated_at DESC);

-- 2. Kullanıcı Profil & Tercih Tablosu
CREATE TABLE IF NOT EXISTS public.nexus_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Zorunlu Row Level Security (RLS) Aktivasyonu
ALTER TABLE public.nexus_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nexus_profiles ENABLE ROW LEVEL SECURITY;

-- Yalnızca oturum açmış kullanıcı kendi kayıtlarını görebilir ve değiştirebilir
CREATE POLICY "Users can view own records"
  ON public.nexus_records FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own records"
  ON public.nexus_records FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own records"
  ON public.nexus_records FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own records"
  ON public.nexus_records FOR DELETE
  USING (auth.uid() = user_id);

CREATE POLICY "Users manage own profile"
  ON public.nexus_profiles FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. Supabase Realtime Yayını
ALTER PUBLICATION supabase_realtime ADD TABLE public.nexus_records;

-- 5. Belgeler & Dosyalar için Storage Bucket (Opsiyonel)
INSERT INTO storage.buckets (id, name, public)
VALUES ('nexus-documents', 'nexus-documents', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Users manage own storage files"
  ON storage.objects FOR ALL
  USING (bucket_id = 'nexus-documents' AND auth.uid()::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'nexus-documents' AND auth.uid()::text = (storage.foldername(name))[1]);
