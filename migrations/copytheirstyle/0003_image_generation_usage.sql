-- Daily count of Gemini look-image requests. The production API has no login, so a daily cap
-- (GEMINI_DAILY_LIMIT, default 20) keeps strangers from spending the Gemini quota.
CREATE TABLE IF NOT EXISTS image_generation_usage (
 day TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0
);
