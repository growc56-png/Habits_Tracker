-- PostgreSQL migration: run once against the existing database.
-- Old constraints incorrectly allowed only one completion per habit ever
-- and only one completion for the whole date across all users.
ALTER TABLE habit_done
    DROP CONSTRAINT IF EXISTS habit_done_habit_id_key;

ALTER TABLE habit_done
    DROP CONSTRAINT IF EXISTS habit_done_completed_on_key;

ALTER TABLE habit_done
    ADD CONSTRAINT uq_habit_done_user_habit_date
    UNIQUE (user_id, habit_id, completed_on);

-- Existing rows used the old format " DD.MM.YYYY".
-- Convert valid old dates to ISO format YYYY-MM-DD.
UPDATE habit_done
SET completed_on = to_char(to_date(trim(completed_on), 'DD.MM.YYYY'), 'YYYY-MM-DD')
WHERE trim(completed_on) ~ '^\d{2}\.\d{2}\.\d{4}$';
