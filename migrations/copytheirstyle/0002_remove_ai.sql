-- Copy Their Style no longer runs AI itself: thinking happens in the user's own LLM over MCP,
-- and drafts are saved straight into records. The runner queue, session history and
-- encrypted AI settings are gone. (They held no data in production when this ran.)
DROP INDEX IF EXISTS sessions_product;
DROP INDEX IF EXISTS sessions_look;
DROP INDEX IF EXISTS sessions_job;
DROP TABLE IF EXISTS sessions;
DROP INDEX IF EXISTS jobs_status;
DROP TABLE IF EXISTS jobs;
DROP TABLE IF EXISTS app_settings;
