-- Запись в истории: снятие эскроу взноса без изменения доступного баланса (поражение в матче)
ALTER TYPE "TransactionType" ADD VALUE 'MATCH_ESCROW';
