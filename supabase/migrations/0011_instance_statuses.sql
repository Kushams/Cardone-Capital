-- 0011_instance_statuses.sql
-- Staff-issued documents (wire instructions, migration 0010 / src/lib/wire.ts)
-- live in document_instances with two statuses the original check constraint
-- did not know: ISSUED (a per-client copy handed to the client, no signature
-- involved) and VOIDED (superseded or withdrawn; never shown to clients).
ALTER TABLE document_instances DROP CONSTRAINT document_instances_status_check;
ALTER TABLE document_instances ADD CONSTRAINT document_instances_status_check
  CHECK (status IN ('DRAFT','PENDING_SIGNATURE','SIGNED','EXECUTED','ISSUED','VOIDED'));
