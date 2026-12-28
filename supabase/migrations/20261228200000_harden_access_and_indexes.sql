-- Access and performance clean-up. No data changes.

-- 1. Signed-out visitors never read or write app tables, and signed-in users
--    never touch the OAuth bookkeeping. RLS already returns no rows in both
--    cases; removing the grants makes a future policy mistake harmless.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON public.oauth_clients, public.oauth_codes, public.oauth_tokens FROM authenticated;

-- 2. The in-app AI write feature was reverted (PR #17) but its functions stayed
--    callable by any signed-in user. Definitions are kept so this is reversible:
--    GRANT EXECUTE ON FUNCTION ... TO authenticated;
REVOKE EXECUTE ON FUNCTION public.create_ai_transaction_once(uuid, text, numeric, text, timestamptz) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.execute_ai_write_once(uuid, jsonb) FROM authenticated;

-- 3. Ownership policies: evaluate auth.uid() once per query instead of once per
--    row, and apply them to signed-in users only. Same rule, same rows.
DO $$
DECLARE
  p RECORD;
BEGIN
  FOR p IN
    SELECT tablename, policyname, qual, with_check FROM pg_policies
    WHERE schemaname = 'public'
      AND coalesce(qual, with_check) = '(auth.uid() = user_id)'
  LOOP
    EXECUTE format('ALTER POLICY %I ON public.%I TO authenticated', p.policyname, p.tablename)
      || CASE WHEN p.qual IS NOT NULL THEN ' USING ((SELECT auth.uid()) = user_id)' ELSE '' END
      || CASE WHEN p.with_check IS NOT NULL THEN ' WITH CHECK ((SELECT auth.uid()) = user_id)' ELSE '' END;
  END LOOP;
END $$;

-- 4. Indexes for the queries the app runs and for every foreign key.
CREATE INDEX IF NOT EXISTS transactions_user_created_idx ON public.transactions (user_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS action_logs_user_created_idx ON public.action_logs (user_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS chat_sessions_user_updated_idx ON public.chat_sessions (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS chat_messages_session_created_idx ON public.chat_messages (session_id, created_at);
CREATE INDEX IF NOT EXISTS chat_messages_user_idx ON public.chat_messages (user_id);
CREATE INDEX IF NOT EXISTS ai_write_requests_transaction_idx ON public.ai_write_requests (transaction_id);
CREATE INDEX IF NOT EXISTS oauth_codes_client_idx ON public.oauth_codes (client_id);
CREATE INDEX IF NOT EXISTS oauth_codes_user_idx ON public.oauth_codes (user_id);
CREATE INDEX IF NOT EXISTS oauth_tokens_client_idx ON public.oauth_tokens (client_id);
CREATE INDEX IF NOT EXISTS oauth_tokens_user_idx ON public.oauth_tokens (user_id);
