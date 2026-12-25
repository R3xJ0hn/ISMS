-- Apply once inside a transaction. No student or membership data is rewritten.
SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

CREATE TYPE public."StudentStatus" AS ENUM ('Active', 'Graduated', 'Withdrawn', 'Transferred', 'Inactive');

ALTER TABLE public.students
  ADD COLUMN student_status public."StudentStatus" NOT NULL DEFAULT 'Active',
  ALTER COLUMN email DROP NOT NULL,
  ALTER COLUMN birth_date DROP NOT NULL,
  ADD CONSTRAINT students_status_identity_check CHECK (
    CASE WHEN student_status = 'Active' THEN email IS NOT NULL AND birth_date IS NOT NULL
    ELSE NULLIF(btrim(student_number), '') IS NOT NULL
      AND btrim(first_name) <> '' AND btrim(last_name) <> ''
    END
  );
