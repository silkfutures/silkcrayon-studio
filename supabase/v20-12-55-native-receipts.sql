begin;
alter table public.studio_documents drop constraint if exists studio_documents_source_type_check;
alter table public.studio_documents add constraint studio_documents_source_type_check
 check (source_type in ('booking','project','invoice','studio_payment','mix_job'));
-- The existing message activity log is the atomic automatic-send claim.
-- Failed attempts can be retried; in-flight or successfully sent versions cannot.
create unique index if not exists message_activity_auto_receipt_once
 on public.message_activity(source)
 where source like 'Auto receipt · %' and status in ('sending','sent');
commit;
