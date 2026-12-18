ALTER TABLE public.support_messages DROP CONSTRAINT support_messages_role_check;
ALTER TABLE public.support_messages ADD CONSTRAINT support_messages_role_check
  CHECK (role = ANY (ARRAY['user'::text, 'assistant'::text, 'system'::text, 'agent'::text]));

ALTER TABLE public.support_messages ADD COLUMN sender_id uuid;
ALTER TABLE public.support_threads ADD COLUMN staff_read_at timestamptz;
ALTER TABLE public.support_threads ADD COLUMN last_message_preview text;

UPDATE public.support_threads t
SET last_message_preview = (
  SELECT left(m.content, 80) FROM public.support_messages m
  WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1
);

CREATE INDEX idx_support_threads_updated ON public.support_threads (updated_at DESC, id);

DROP POLICY "user manage own messages" ON public.support_messages;
DROP POLICY "admins view all messages" ON public.support_messages;
DROP POLICY "admins view all threads" ON public.support_threads;

CREATE POLICY "read own or staff read all messages" ON public.support_messages
  FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR (select private.has_role((select auth.uid()), 'super_admin'::app_role))
    OR (select private.has_role((select auth.uid()), 'admin'::app_role))
  );

CREATE POLICY "user insert own messages" ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND role = ANY (ARRAY['user'::text, 'assistant'::text])
    AND sender_id IS NULL
  );

CREATE POLICY "user delete own messages" ON public.support_messages
  FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "staff view all threads" ON public.support_threads
  FOR SELECT TO authenticated
  USING (
    (select private.has_role((select auth.uid()), 'super_admin'::app_role))
    OR (select private.has_role((select auth.uid()), 'admin'::app_role))
  );