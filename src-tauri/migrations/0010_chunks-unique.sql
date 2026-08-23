DROP INDEX `idx_chunks_document`;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_chunks_document` ON `chunks` (`document_id`,`chunk_index`);