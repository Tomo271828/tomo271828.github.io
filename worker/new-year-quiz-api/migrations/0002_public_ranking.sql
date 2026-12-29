CREATE INDEX IF NOT EXISTS public_solvers_by_rank ON solvers(rank)
WHERE display_name IS NOT NULL AND moderated = 0;
