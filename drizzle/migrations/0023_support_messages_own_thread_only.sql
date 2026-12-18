DROP POLICY "user insert own messages" ON public.support_messages;

CREATE POLICY "user insert own messages" ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND role = ANY (ARRAY['user'::text, 'assistant'::text])
    AND sender_id IS NULL
    AND EXISTS (
      SELECT 1 FROM public.support_threads t
      WHERE t.id = support_messages.thread_id AND t.user_id = (select auth.uid())
    )
  );