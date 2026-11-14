-- Teacher profiles own class assignments through employee_id before account setup.
-- Keep the unique user link and foreign keys; allow it to stay empty until activation.
ALTER TABLE public.teachers ALTER COLUMN user_id DROP NOT NULL;
