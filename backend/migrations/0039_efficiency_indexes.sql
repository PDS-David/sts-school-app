-- Indexes for frequent lookups that could only scan the whole table.
CREATE INDEX IF NOT EXISTS idx_messages_recipient_created ON public.messages (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender_created    ON public.messages (sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scores_term_class          ON public.scores (term_id, class_name);
CREATE INDEX IF NOT EXISTS idx_invoices_student           ON public.invoices (student_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student        ON public.submissions (student_id);
