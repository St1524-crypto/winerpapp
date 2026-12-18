ALTER TABLE public.support_threads ADD COLUMN last_message_at timestamptz;
ALTER TABLE public.support_threads ADD COLUMN last_member_message_at timestamptz;

UPDATE public.support_threads t SET
  last_message_at = (SELECT max(m.created_at) FROM public.support_messages m WHERE m.thread_id = t.id),
  last_member_message_at = (SELECT max(m.created_at) FROM public.support_messages m WHERE m.thread_id = t.id AND m.role = 'user');

CREATE INDEX idx_support_threads_last_message ON public.support_threads (last_message_at DESC NULLS LAST, id);

CREATE OR REPLACE FUNCTION public.support_messages_track_thread()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.support_threads SET
    last_message_at = NEW.created_at,
    last_member_message_at = CASE WHEN NEW.role = 'user' THEN NEW.created_at ELSE last_member_message_at END,
    last_message_preview = left(CASE WHEN NEW.role = 'agent' THEN '客服：' ELSE '' END || NEW.content, 80)
  WHERE id = NEW.thread_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.support_messages_track_thread() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_support_messages_track_thread
  AFTER INSERT ON public.support_messages
  FOR EACH ROW EXECUTE FUNCTION public.support_messages_track_thread();