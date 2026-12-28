-- Atomic ledger writes. Each user action (movement, debt, transfer, wallet
-- deletion, restore) is one function call: the rows and their history entry are
-- saved together or not at all.
--
-- Every function is SECURITY INVOKER, so the row-level policies still decide
-- what the caller can touch. history payloads keep the shapes the app has always
-- written to action_logs, so old entries stay restorable.
--
-- Error codes: PT400 invalid input, PT401 signed out, PT404 missing, PT409 the
-- data changed since the caller read it. PostgREST turns them into HTTP statuses.

CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Wallet slug stored at the end of a title: "Spesa [busta]", "... [busta-transfer]".
-- Must match WALLET_TAG_REGEX in lib/transactions.ts.
CREATE FUNCTION private.wallet_slug(p_title text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT regexp_replace(substring(p_title FROM '\[([a-zA-Z0-9_-]+)\]$'), '(.)-transfer$', '\1')
$$;

-- Insert a movement, or overwrite it when the id already exists.
CREATE FUNCTION private.put_transaction(p_row jsonb)
RETURNS public.transactions LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  v_row public.transactions;
  v_amount numeric := (p_row->>'amount')::numeric;
BEGIN
  -- The upper bound also rejects NaN and Infinity, which sort above every number.
  IF coalesce(btrim(p_row->>'title'), '') = ''
     OR v_amount IS NULL OR v_amount <= 0 OR v_amount >= 1e12
     OR coalesce(p_row->>'type', '') NOT IN ('income', 'expense') THEN
    RAISE EXCEPTION 'Invalid movement' USING ERRCODE = 'PT400';
  END IF;

  INSERT INTO public.transactions AS t (id, user_id, title, amount, type, created_at)
  VALUES (
    coalesce((p_row->>'id')::uuid, gen_random_uuid()),
    (SELECT auth.uid()),
    p_row->>'title',
    v_amount,
    p_row->>'type',
    coalesce((p_row->>'created_at')::timestamptz, now())
  )
  ON CONFLICT (id) DO UPDATE
    SET title = excluded.title, amount = excluded.amount,
        type = excluded.type, created_at = excluded.created_at
  RETURNING t.* INTO v_row;
  RETURN v_row;
END $$;

-- Save one user action. p_before holds the rows as the caller last saw them,
-- p_after the rows as they should become:
--   only in p_after  -> insert    in both (same id) -> update    only in p_before -> delete
-- Transfers always pass [source, destination].
-- p_request_id becomes the history entry's id, so repeating a call whose answer
-- was lost returns the first result instead of writing twice.
CREATE FUNCTION public.ledger_write(
  p_request_id uuid, p_type text, p_label text,
  p_before jsonb DEFAULT '[]', p_after jsonb DEFAULT '[]'
)
RETURNS jsonb LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_transfer boolean := p_type LIKE '%\_transfer';
  v_item jsonb;
  v_row public.transactions;
  v_log public.action_logs;
  v_saved jsonb := '[]';
  v_undo jsonb;
  v_redo jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = 'PT401';
  END IF;
  IF p_request_id IS NULL OR coalesce(btrim(p_label), '') = ''
     OR coalesce(jsonb_typeof(p_before), '') <> 'array' OR coalesce(jsonb_typeof(p_after), '') <> 'array' THEN
    RAISE EXCEPTION 'Invalid request' USING ERRCODE = 'PT400';
  END IF;

  -- Shape: how many rows each kind of action reads and writes.
  IF NOT (CASE
    WHEN p_type IN ('add_transaction', 'add_debt')
      THEN jsonb_array_length(p_before) = 0 AND jsonb_array_length(p_after) = 1
    WHEN p_type IN ('edit_transaction', 'edit_debt', 'toggle_debt')
      THEN jsonb_array_length(p_before) = 1 AND jsonb_array_length(p_after) = 1
           AND p_before->0->>'id' = p_after->0->>'id'
    WHEN p_type IN ('delete_transaction', 'delete_debt')
      THEN jsonb_array_length(p_before) = 1 AND jsonb_array_length(p_after) = 0
    WHEN p_type = 'add_transfer'
      THEN jsonb_array_length(p_before) = 0 AND jsonb_array_length(p_after) = 2
    -- Old transfers can lack their destination row: editing one recreates it.
    WHEN p_type = 'edit_transfer'
      THEN jsonb_array_length(p_before) IN (1, 2) AND jsonb_array_length(p_after) = 2
           AND p_before->0->>'id' = p_after->0->>'id'
           AND p_before->1->>'id' IS NOT DISTINCT FROM p_after->1->>'id'
    WHEN p_type = 'delete_transfer'
      THEN jsonb_array_length(p_before) IN (1, 2) AND jsonb_array_length(p_after) = 0
    ELSE false
  END IS TRUE) THEN
    RAISE EXCEPTION 'Invalid rows for action %', p_type USING ERRCODE = 'PT400';
  END IF;
  -- An insert never names its own id: that could overwrite an unrelated row.
  IF p_type LIKE 'add\_%' AND jsonb_path_exists(p_after, '$[*].id') THEN
    RAISE EXCEPTION 'New movements cannot carry an id' USING ERRCODE = 'PT400';
  END IF;
  IF v_transfer AND jsonb_array_length(p_after) = 2 AND (
    p_after->0->>'type' IS DISTINCT FROM 'expense' OR p_after->1->>'type' IS DISTINCT FROM 'income'
    OR (p_after->0->>'amount')::numeric IS DISTINCT FROM (p_after->1->>'amount')::numeric
    OR (p_after->0->>'created_at')::timestamptz IS DISTINCT FROM (p_after->1->>'created_at')::timestamptz
    OR coalesce(private.wallet_slug(p_after->0->>'title') = private.wallet_slug(p_after->1->>'title'), true)
  ) THEN
    RAISE EXCEPTION 'A transfer needs two matching movements in different wallets' USING ERRCODE = 'PT400';
  END IF;

  INSERT INTO public.action_logs (id, user_id, type, label, is_cancelled)
  VALUES (p_request_id, v_uid, p_type, p_label, false)
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN
    SELECT * INTO v_log FROM public.action_logs WHERE id = p_request_id AND user_id = v_uid;
    IF NOT FOUND OR v_log.type <> p_type THEN
      RAISE EXCEPTION 'Request id already used' USING ERRCODE = 'PT409';
    END IF;
    RETURN CASE
      WHEN p_type LIKE 'delete\_%' THEN '[]'::jsonb
      WHEN v_transfer THEN jsonb_build_array(v_log.redo_data->'sourceTx', v_log.redo_data->'destTx')
      ELSE jsonb_build_array(v_log.redo_data)
    END;
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_before) LOOP
    SELECT * INTO v_row FROM public.transactions
    WHERE id = (v_item->>'id')::uuid AND user_id = v_uid FOR UPDATE;
    IF NOT FOUND OR (v_row.title, v_row.amount, v_row.type, v_row.created_at) IS DISTINCT FROM
       (v_item->>'title', (v_item->>'amount')::numeric, v_item->>'type', (v_item->>'created_at')::timestamptz) THEN
      RAISE EXCEPTION 'The movement changed since it was loaded' USING ERRCODE = 'PT409';
    END IF;
  END LOOP;

  IF p_type LIKE 'delete\_%' THEN
    DELETE FROM public.transactions
    WHERE user_id = v_uid AND id IN (SELECT (value->>'id')::uuid FROM jsonb_array_elements(p_before));
  END IF;
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_after) LOOP
    v_saved := v_saved || jsonb_build_array(to_jsonb(private.put_transaction(v_item)));
  END LOOP;

  IF v_transfer THEN
    v_undo := CASE WHEN p_type = 'add_transfer'
      THEN jsonb_build_object('sourceId', v_saved->0->'id', 'destId', v_saved->1->'id')
      ELSE jsonb_build_object('sourceTx', p_before->0, 'destTx', p_before->1) END;
    v_redo := CASE WHEN p_type = 'delete_transfer'
      THEN jsonb_build_object('sourceId', p_before->0->'id', 'destId', p_before->1->'id')
      ELSE jsonb_build_object('sourceTx', v_saved->0, 'destTx', v_saved->1) END;
  ELSE
    v_undo := coalesce(p_before->0, jsonb_build_object('id', v_saved->0->'id'));
    v_redo := coalesce(v_saved->0, jsonb_build_object('id', p_before->0->'id'));
  END IF;
  UPDATE public.action_logs SET undo_data = v_undo, redo_data = v_redo WHERE id = p_request_id;

  RETURN v_saved;
END $$;

-- Delete a wallet with the movements filed under it, as one restorable action.
-- The other half of a transfer stays, so the other wallets' balances do not move.
-- Returns the number of movements removed.
CREATE FUNCTION public.ledger_delete_wallet(p_request_id uuid, p_wallet_id uuid)
RETURNS integer LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_wallet public.wallets;
  v_log public.action_logs;
  v_default text;
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = 'PT401';
  END IF;

  SELECT * INTO v_log FROM public.action_logs WHERE id = p_request_id AND user_id = v_uid;
  IF FOUND THEN
    IF v_log.type <> 'delete_wallet' THEN
      RAISE EXCEPTION 'Request id already used' USING ERRCODE = 'PT409';
    END IF;
    RETURN jsonb_array_length(v_log.undo_data->'transactions');
  END IF;

  -- Lock every wallet of the user, so two deletions cannot remove the last two.
  PERFORM 1 FROM public.wallets WHERE user_id = v_uid ORDER BY id FOR UPDATE;
  SELECT * INTO v_wallet FROM public.wallets WHERE id = p_wallet_id AND user_id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wallet not found' USING ERRCODE = 'PT404';
  END IF;
  IF (SELECT count(*) FROM public.wallets WHERE user_id = v_uid) = 1 THEN
    RAISE EXCEPTION 'The last wallet cannot be deleted' USING ERRCODE = 'PT400';
  END IF;

  -- Untagged movements belong to the default wallet, the first one shown.
  SELECT slug INTO v_default FROM public.wallets WHERE user_id = v_uid ORDER BY position, created_at, id LIMIT 1;

  WITH gone AS (
    DELETE FROM public.transactions
    WHERE user_id = v_uid AND coalesce(private.wallet_slug(title), v_default) = v_wallet.slug
    RETURNING *
  )
  SELECT coalesce(jsonb_agg(to_jsonb(gone)), '[]') INTO v_rows FROM gone;
  DELETE FROM public.wallets WHERE id = v_wallet.id;

  INSERT INTO public.action_logs (id, user_id, type, label, undo_data, redo_data, is_cancelled)
  VALUES (
    p_request_id, v_uid, 'delete_wallet',
    format('Eliminato portafoglio %s (%s movimenti)', v_wallet.name, jsonb_array_length(v_rows)),
    jsonb_build_object('wallet', to_jsonb(v_wallet), 'transactions', v_rows),
    jsonb_build_object('walletId', v_wallet.id), false
  );
  RETURN jsonb_array_length(v_rows);
END $$;

-- Put back the state from before one history entry. State-based on purpose: it
-- recreates rows that are missing and ignores rows already gone, because entries
-- written before this migration did not record every deletion.
CREATE FUNCTION private.revert_action(p_log public.action_logs)
RETURNS void LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  v_undo jsonb := p_log.undo_data;
  v_restore jsonb := '[]';
  v_remove uuid[] := '{}';
  v_item jsonb;
BEGIN
  CASE
    WHEN p_log.type IN ('add_transaction', 'add_debt') THEN
      v_remove := ARRAY[(v_undo->>'id')::uuid];
    WHEN p_log.type IN ('delete_transaction', 'delete_debt', 'edit_transaction', 'edit_debt', 'toggle_debt', 'redeem_debt') THEN
      v_restore := jsonb_build_array(v_undo);
    WHEN p_log.type = 'add_transfer' THEN
      v_remove := ARRAY[(v_undo->>'sourceId')::uuid, (v_undo->>'destId')::uuid];
    WHEN p_log.type IN ('delete_transfer', 'edit_transfer') THEN
      v_restore := jsonb_build_array(v_undo->'sourceTx', v_undo->'destTx');
      -- The edit recreated a missing destination: remove it again.
      IF coalesce(jsonb_typeof(v_undo->'destTx'), 'null') = 'null' THEN
        v_remove := ARRAY[(p_log.redo_data->'destTx'->>'id')::uuid];
      END IF;
    WHEN p_log.type = 'delete_wallet' THEN
      INSERT INTO public.wallets SELECT * FROM jsonb_populate_record(NULL::public.wallets, v_undo->'wallet')
      ON CONFLICT DO NOTHING;
      v_restore := v_undo->'transactions';
    ELSE
      RAISE EXCEPTION 'Action % cannot be restored', p_log.type USING ERRCODE = 'PT400';
  END CASE;

  DELETE FROM public.transactions WHERE id = ANY (v_remove) AND user_id = (SELECT auth.uid());
  FOR v_item IN SELECT value FROM jsonb_array_elements(v_restore) WHERE jsonb_typeof(value) = 'object' LOOP
    IF v_item->>'id' IS NULL THEN
      RAISE EXCEPTION 'History entry is incomplete' USING ERRCODE = 'PT400';
    END IF;
    PERFORM private.put_transaction(v_item);
  END LOOP;
END $$;

-- Undo every action newer than the given one, newest first. All or nothing.
-- Returns how many actions were undone.
CREATE FUNCTION public.ledger_restore_to(p_action_id uuid)
RETURNS integer LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_target public.action_logs;
  v_log public.action_logs;
  v_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = 'PT401';
  END IF;
  -- A double tap waits here, then finds nothing left to undo.
  PERFORM pg_advisory_xact_lock(hashtextextended('ledger_restore:' || v_uid, 0));

  SELECT * INTO v_target FROM public.action_logs WHERE id = p_action_id AND user_id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'History entry not found' USING ERRCODE = 'PT404';
  END IF;

  FOR v_log IN
    SELECT * FROM public.action_logs
    WHERE user_id = v_uid AND is_cancelled IS NOT TRUE
      AND (created_at, id) > (v_target.created_at, v_target.id)
    ORDER BY created_at DESC, id DESC
  LOOP
    PERFORM private.revert_action(v_log);
    UPDATE public.action_logs SET is_cancelled = true WHERE id = v_log.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO authenticated;
REVOKE EXECUTE ON FUNCTION
  public.ledger_write(uuid, text, text, jsonb, jsonb),
  public.ledger_delete_wallet(uuid, uuid),
  public.ledger_restore_to(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION
  public.ledger_write(uuid, text, text, jsonb, jsonb),
  public.ledger_delete_wallet(uuid, uuid),
  public.ledger_restore_to(uuid) TO authenticated;
