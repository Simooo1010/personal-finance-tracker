-- Baseline: the public schema as it stood in production before the first
-- migration Supabase recorded (20261104195152). It replaces the six root-level
-- supabase_migration*.sql files, which were pasted by hand into the SQL editor.
-- Production already has all of this: mark it as applied there, never run it.
--   npx supabase migration repair --status applied 20260624000000

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

-- The original CREATE TABLE was never committed; rebuilt from the live catalog.
CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  title TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense'))
);

CREATE TABLE IF NOT EXISTS public.wallets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  position INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, slug)
);

-- 2. Add user_id column to transactions
ALTER TABLE public.transactions 
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- 3. Enable RLS on both tables
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policies for transactions
CREATE POLICY "Users can view own transactions" ON public.transactions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own transactions" ON public.transactions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own transactions" ON public.transactions
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own transactions" ON public.transactions
  FOR DELETE USING (auth.uid() = user_id);

-- 5. RLS Policies for wallets
CREATE POLICY "Users can view own wallets" ON public.wallets
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own wallets" ON public.wallets
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own wallets" ON public.wallets
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own wallets" ON public.wallets
  FOR DELETE USING (auth.uid() = user_id);


CREATE TABLE IF NOT EXISTS action_logs (
  id UUID PRIMARY KEY DEFAULT extensions.uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  type TEXT NOT NULL,
  label TEXT NOT NULL,
  undo_data JSONB,
  redo_data JSONB,
  is_cancelled BOOLEAN DEFAULT FALSE
);

ALTER TABLE action_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own action logs"
  ON action_logs FOR ALL
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.ai_analysis (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  first_generation_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_generation_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_auto_generation_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  analysis_text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.ai_analysis ENABLE ROW LEVEL SECURITY;

-- RLS Policies for ai_analysis
CREATE POLICY "Users can view own AI analysis" ON public.ai_analysis
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own AI analysis" ON public.ai_analysis
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own AI analysis" ON public.ai_analysis
  FOR UPDATE USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view own chat messages" ON public.chat_messages
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own chat messages" ON public.chat_messages
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 1. Create chat_sessions table
CREATE TABLE IF NOT EXISTS public.chat_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Nuova chat',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS for chat_sessions
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own chat sessions" ON public.chat_sessions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own chat sessions" ON public.chat_sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own chat sessions" ON public.chat_sessions
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own chat sessions" ON public.chat_sessions
  FOR DELETE USING (auth.uid() = user_id);

-- Production has no UPDATE/DELETE policy on chat_messages: messages go away
-- only through the ON DELETE CASCADE from their session.
ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES public.chat_sessions(id) ON DELETE CASCADE;

-- 3. Create user_ai_memory table for long-term AI memory
CREATE TABLE IF NOT EXISTS public.user_ai_memory (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  memory_text TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS for user_ai_memory
ALTER TABLE public.user_ai_memory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own AI memory" ON public.user_ai_memory
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own AI memory" ON public.user_ai_memory
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own AI memory" ON public.user_ai_memory
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own AI memory" ON public.user_ai_memory
  FOR DELETE USING (auth.uid() = user_id);

-- OAuth 2.1 + PKCE authorization server for external AI clients. No financial
-- data: OAuth bookkeeping plus the user's Supabase session tokens, so that
-- requests from AI clients can be turned into a normal RLS-scoped Supabase
-- client (no service-role access to financial tables is ever used).
--
-- RLS is enabled with no policies, so only the server (using the
-- SUPABASE_SERVICE_ROLE_KEY, never exposed to the browser) can read/write
-- them.
-- =============================================

-- 1. Registered OAuth clients (Claude, ChatGPT, MCP inspector, ...)
CREATE TABLE IF NOT EXISTS public.oauth_clients (
  client_id TEXT PRIMARY KEY,
  client_secret TEXT,
  client_name TEXT,
  redirect_uris TEXT[] NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Short-lived authorization codes (PKCE), issued after user consent
CREATE TABLE IF NOT EXISTS public.oauth_codes (
  code TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES public.oauth_clients(client_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL DEFAULT 'S256',
  supabase_access_token TEXT NOT NULL,
  supabase_refresh_token TEXT NOT NULL,
  supabase_expires_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Issued access/refresh token pairs.
--    `expires_at` is our own opaque access_token's lifetime (long-lived, e.g.
--    30 days — the AI client only needs to re-auth via refresh_token after
--    this). `supabase_*` fields are refreshed transparently server-side
--    whenever the underlying Supabase session nears `supabase_expires_at`,
--    without the AI client needing to know.
CREATE TABLE IF NOT EXISTS public.oauth_tokens (
  access_token TEXT PRIMARY KEY,
  refresh_token TEXT NOT NULL UNIQUE,
  client_id TEXT NOT NULL REFERENCES public.oauth_clients(client_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  supabase_access_token TEXT NOT NULL,
  supabase_refresh_token TEXT NOT NULL,
  supabase_expires_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.oauth_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oauth_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oauth_tokens ENABLE ROW LEVEL SECURITY;

-- No policies are defined on purpose: these tables are only ever touched
-- server-side with the service-role key, which bypasses RLS. Browser/anon
-- clients get zero access.

-- Housekeeping: periodically prune expired codes/tokens (run manually or on
-- a schedule — no cost, just keeps the tables small).
-- DELETE FROM public.oauth_codes WHERE expires_at < NOW();
-- DELETE FROM public.oauth_tokens WHERE expires_at < NOW() - INTERVAL '30 days';
