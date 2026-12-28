ALTER TABLE "po_rep_indexer_run" RENAME TO "filecoin_indexer_run";
ALTER TABLE "filecoin_indexer_run" RENAME CONSTRAINT "po_rep_indexer_run_pkey" TO "filecoin_indexer_run_pkey";
