-- Resend: an e-mail may be sent or failed as well as waiting. Only up: the runner has no down step.
ALTER TABLE emails DROP CONSTRAINT emails_status_check;
ALTER TABLE emails ADD CONSTRAINT emails_status_check CHECK (status IN ('waiting', 'sent', 'failed'));
