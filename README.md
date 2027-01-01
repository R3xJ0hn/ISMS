# ISMS — Student Information Management System

ISMS is a school portal for public admissions, student records, employee and teacher management, and classes connected to Google Sheets. Teachers can view their class rosters and manage which grading periods students can see. Students can review their information and view their own classwork and grades.

The project uses Next.js App Router, React, TypeScript, PostgreSQL, Prisma, and Tailwind CSS.

Already using a running installation? Start with [Set up the school](#set-up-the-school) and [Create teacher and student accounts](#create-teacher-and-student-accounts). To run the project on your computer, follow the setup steps below.

## 1. Prepare your tools

You need:

- **Node.js 22.12 or later within version 22, or Node.js 24**, with npm.
- **A PostgreSQL database**, either local or hosted on Neon. Use a separate development database while setting up.
- **An email provider**: Resend or an SMTP account. Email is needed for account activation, verification, and password recovery.
- **A code editor and terminal** opened in the project folder, where `package.json` is located.

Cloudinary is optional for profile photos. Google Apps Script is needed to display spreadsheet records inside classes.

### Academic terms setup

As a super administrator, open **Academics → Academic Terms**. Add a scheme using a preset, then adjust its ordered terms and grading periods. Available presets cover college grading with four or three periods, SHS with Q1–Q4 across two semesters, and three terms with one overall grade per term. Each period has a display name and an exact Google Sheets worksheet name. You can add or remove terms and periods before saving, edit unused schemes, or duplicate a scheme to create a new version.

Assign a scheme to each program using **Program calendar** on this page. Add/Edit Class then offers the terms belonging to that program's scheme. Teacher visibility controls, classwork, student grades, To-dos, class filters, and Excel exports read the class's saved periods. Changing a program's default does not change existing classes. Schemes referenced by programs or classes cannot be structurally edited; duplicate them to create a new version. Disconnect a class's spreadsheet before changing its assigned term.

For each period, configure its exact worksheet name and its numeric column in REPORT (C = 3, D = 4, and so on). Each term also has separate REPORT columns for the average and equivalent. Column B remains the student name; identifiers come from INPUT. These mappings are sent by the server to Apps Script, not selected by the student.

For an existing database, apply the additive setup once, then regenerate Prisma:

```sh
node script/migrate-dynamic-academics.mjs --check
node script/migrate-dynamic-academics.mjs
npx prisma generate --generator client
```

The migration runner uses `DATABASE_URL` and adds the scheme tables if needed. It maps existing class semesters to saved terms, copies visibility settings into period rows, assigns a default legacy scheme to programs without one, then removes the obsolete Semester enum and four visibility columns in the same transaction. `--check` runs the migration and rolls it back. It verifies copied visibility and compares hashes of enrollments, spreadsheet links and other protected class/program data before committing. SQL files are in [prisma/updates](prisma/updates). New databases created from the current Prisma schema already have the new structure and do not need these migrations.

Copy [script/app-script.js](script/app-script.js) into Apps Script and update its deployed version before using a new scheme. The script returns `calendar_version: 2` and reads the period worksheets and REPORT columns supplied by the class calendar. Only the immutable migrated scheme accepts older responses; every configured period must still match. New schemes show an update-required message for older deployments instead of guessing a grade layout.

Check that Node.js and npm are available:

```sh
node --version
npm --version
```

On Windows, if PowerShell blocks `npm` or `npx`, use `npm.cmd` and `npx.cmd` in the commands below.

## 2. Install the project

Download or clone this repository, open its folder, then install the dependencies:

```sh
npm ci
```

## 3. Create your environment file

Create a file named `.env` in the project root, beside `package.json`. There is currently no bundled `.env.example`.

Start with these settings and replace every placeholder:

```dotenv
DATABASE_URL="postgresql://DB_USER:DB_PASSWORD@DB_HOST:5432/DB_NAME?sslmode=verify-full"
APP_URL="http://localhost:3000"
JWT_SECRET="REPLACE_WITH_YOUR_GENERATED_SESSION_SECRET"
STUDENT_UPDATE_LINK_SECRET="REPLACE_WITH_A_SEPARATE_GENERATED_SECRET"
```

For Neon, use the connection string from your database dashboard with `sslmode=verify-full` to explicitly verify the server certificate and hostname. Use the same SSL setting in your deployment's `DATABASE_URL`. `JWT_SECRET` must contain at least 32 bytes. Generate a random secret with this command, then run it again for `STUDENT_UPDATE_LINK_SECRET`:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Keep `.env` private. Use your actual HTTPS website address for `APP_URL` when deploying. Restart the development server after changing environment settings.

### Public search listings

Set `APP_URL` to the public HTTPS address of this application and redeploy. Canonical links, homepage structured data and the sitemap use `APP_URL`, falling back to `NEXT_PUBLIC_APP_URL` or Vercel’s `VERCEL_PROJECT_PRODUCTION_URL`. Without a public HTTPS address, the app omits these links and returns an empty sitemap.

### Set up your school

Each database has one school identity. Admins and super admins can open **Site Settings** and scroll to **Branding**, enter the school's name, add an optional header subtitle and upload a JPEG, PNG or WebP logo up to 5 MB. The portal header preview updates before you save. Uploads use the same Cloudinary credentials as profile photos. Leave the upload blank to keep a saved logo, or select **Remove current logo** to stop displaying it.

The saved name appears in portal headers, page titles, search and sharing metadata, and email subjects. Changing the name or logo keeps the original public sections, photos and contact details in place. A different name uses a school icon until you upload a logo. Use the shortcuts on the same page to jump to **About Us** or **Contact**. Each section has its own **Save changes** button. Search engines may take time to refresh their listings.

For an existing database missing any branding columns, apply [the branding SQL update](prisma/add-school-branding.sql) once before deploying. Fresh databases created from the current schema already include them.

After deployment, check `/robots.txt` and `/sitemap.xml` on the public site. The sitemap should list the homepage, public information pages, admissions and published program pages. A verified site owner can submit the sitemap and request indexing for the homepage in [Google Search Console](https://search.google.com/search-console).

### Choose one email provider

For **Resend**, add:

```dotenv
RESEND_API_KEY="YOUR_RESEND_API_KEY"
RESEND_FROM_EMAIL="School Portal <portal@your-school.example>"
```

Use a sender address authorized by your Resend account.

For **SMTP**, add these settings instead:

```dotenv
SMTP_HOST="YOUR_SMTP_HOST"
SMTP_PORT="587"
SMTP_USER="YOUR_SMTP_USERNAME"
SMTP_PASS="YOUR_SMTP_PASSWORD"
SMTP_FROM_EMAIL="School Portal <portal@your-school.example>"
```

SMTP takes precedence whenever `SMTP_HOST` is set. Port `465` uses TLS; the default port is `587`. Keep `STUDENT_UPDATE_LINK_SECRET` configured, especially with SMTP: student admission links otherwise fall back to `RESEND_API_KEY`.

### Optional services

Add these only when you are ready to use the corresponding feature:

| Feature | Environment variables | Purpose |
| --- | --- | --- |
| Profile photos | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Upload employee, student, and account photos. All three must belong to the same Cloudinary account. |
| Cloudinary URL alternative | `CLOUDINARY_URL` | Overrides the separate Cloudinary settings when supplied. |
| Class grades and classwork | `GOOGLE_SCRIPT_URL`, `GOOGLE_SCRIPT_SECRET` | Connect the class spreadsheet service; see [Google Sheets setup](#connect-google-sheets). |
| Analytics | `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` | Enable PostHog when both are configured. |

`EMAIL_VERIFICATION_SECRET`, `TEACHER_INVITATION_SECRET`, and `PASSWORD_RESET_SECRET` can override the signing secret for their respective account flows. Each must be at least 32 bytes. Omit them to use `JWT_SECRET`; do not add empty values.

## 4. Prepare the database

Installing packages or starting the app does **not** create database tables, school data, or login accounts.

### Using an existing database

If a maintainer gave you a prepared development database, confirm that it matches [prisma/schema.prisma](prisma/schema.prisma). Generate the Prisma client:

```sh
npx prisma generate --generator client
```

If tables or columns are missing, get the reviewed database upgrade for that database before continuing.

### Starting with an empty development database

Check that `DATABASE_URL` points to your **empty development database**. In your database's SQL editor (for example, Neon's SQL Editor), first run this statement to prepare the sequence used to generate class codes:

```sql
CREATE SEQUENCE IF NOT EXISTS public.classes_class_code_seq AS BIGINT;
```

Then run these commands in the project terminal:

```sh
npx prisma db push
npx prisma generate --generator client
```

This creates the basic tables and relationships from the Prisma schema. Next, follow the class-code upgrade steps below to install its sequence ownership and reference-code protection. These steps do not add accounts, branches, programs, subjects, or sample students.

The seed runner currently has no data modules, so `npx prisma db seed` will not populate the system. If seed modules are added later, review them first: the runner calls their deletion handlers before inserting data.

### Create the first administrator

Skip this if your prepared database already has its administrator. There are no default login credentials, public administrator registration, or bundled administrator setup command.

For a new development database:

1. Run `node` in the terminal to open the Node.js console.
2. Generate a bcrypt password hash and a timestamp using the following JavaScript. Replace the example password with your own strong password before running it.

   ```js
   const { hash } = await import("bcryptjs");
   await hash("REPLACE_WITH_YOUR_OWN_STRONG_PASSWORD", 12);
   new Date().toISOString();
   ```

3. Keep the returned hash and timestamp, then enter `.exit` to leave the console.
4. Open the database editor:

   ```sh
   npx prisma studio
   ```

5. In the `users` table, create **one** account using these values:

   | Field | Value |
   | --- | --- |
   | `email` | Your real email address, in lowercase |
   | `password_hash` | The generated bcrypt hash, without the surrounding console quotes |
   | `role` | `superAdmin` |
   | `email_verified` | `false` |
   | `session_version` | `0` |
   | `updated_at` | The generated timestamp |

   Leave the ID and creation timestamp to their database defaults, and leave optional fields empty. Store the hash in `password_hash`, never the plain password.

6. Start the app in the next step, sign in, and verify your email.

The internal `superAdmin` account is displayed as **Administrator** in the portal and is hidden from ordinary account management. It is intended to be the only account with that role.

### Existing and production database changes

Reviewed incremental upgrades are stored in `prisma/updates`. There is no complete committed migration history: `prisma/migrations` and `prisma/sql` are ignored by Git, so a fresh clone may not contain historical SQL files mentioned in older setup notes.

`prisma db push` alone is not a complete production setup. Additional PostgreSQL checks, indexes, and triggers protect the single administrator account, verification-token targets, subject rules, legacy class uniqueness, and other records. Obtain an approved schema export or reviewed SQL changes from the maintainer before putting a new database into production. The single-administrator protections must be installed after that one account exists.

Back up an existing database before applying upgrades. Do not run old transition files indiscriminately against the current schema, and keep school-reset or cleanup SQL out of routine installation: those operations remove records and can change admission statuses.

#### Install class codes and statuses

For a database that already has its `classes` and `class_students` tables, run the read-only check:

```sh
node tests/migrate-class-code-status.mjs
```

Check that the class and roster counts match the database you intend to update. Copy the returned `target` fingerprint, then replace `YOUR_TARGET_FINGERPRINT` below with that value:

```sh
node tests/migrate-class-code-status.mjs --apply --expected-target=YOUR_TARGET_FINGERPRINT
npx prisma generate --generator client
```

The runner applies [the class-code and status upgrade](prisma/updates/20261018_class_code_status.sql) in a transaction. It preserves existing class data and student assignments, gives existing classes a permanent `CLS-` reference and an **Ongoing** status, and checks the result before committing. Repeating it preserves existing codes and statuses. Use this upgrade after `db push` on an empty development database as well.

#### Enable grade archives

For an existing database, apply [the grade archive migration](prisma/updates/20261226_grade_archives.sql) once in a transaction before deploying the updated portal. It adds `grade_archives`, `student_grades`, and `student_period_grades`. Existing classes keep their status. If Prisma already created these tables on a fresh database, apply only the unique index and three checks at the end of the SQL file. Regenerate the Prisma client before building.

Next, apply [the grade correction migration](prisma/updates/20261226_grade_field_changes.sql) once in a transaction. It identifies existing records as complete snapshots. Deploy the updated portal to all instances before publishing corrections. Older readers cannot reconstruct a result from individual field changes.

#### Enable historical student records

For an existing database with required student email and birth date columns, apply [the historical student migration](prisma/updates/20261225_historical_students.sql) once in a transaction. It assigns **Active** to existing students and preserves their admissions, accounts, and class memberships. For a fresh database created from the updated Prisma schema, install only the `students_status_identity_check` constraint from that file. Regenerate the Prisma client and deploy the updated app before entering historical records.

#### Install admission updates and notifications

For an existing database, check the target and current schema first:

```sh
node script/migrate-admission-updates.mjs
```

Use the printed target fingerprint to apply the additive upgrade:

```sh
node script/migrate-admission-updates.mjs --apply --expected-target=YOUR_TARGET_FINGERPRINT
```

This applies [the admission update migration](prisma/updates/20261020_admission_updates_notifications.sql), adding the **Updated** status and `notifications` table. Existing admissions keep their status. Past updates are not backfilled as notifications. The runner checks the table, indexes, and relationships before committing and reads them back afterward.

## 5. Start the app

```sh
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the public website, or [http://localhost:3000/login](http://localhost:3000/login) to sign in.

The `dev` and `build` commands automatically generate the Prisma client. They do not apply database changes.

Every account must verify its email before accessing the portal. An unverified account is directed to the verification page after signing in. Open the emailed link and confirm verification, then continue to the portal.

## Set up the school

Sign in with the first administrator account and prepare these items in order:

1. **Load the initial branches and programs.** An empty database needs the school's branch, address, program, and public program-category data. Use a reviewed data import or Prisma Studio. The portal currently edits existing programs and assigns branch offerings; it does not provide initial branch or program creation forms.
2. **Manage Subjects:** add each subject's code, name, and units.
3. **Manage Programs:** edit program information, then click a program's name, code, or subject count to assign its subjects.
4. **Manage Branch Programs:** select which programs each branch offers. Public admission and class creation use these assignments.
5. **Manage Last Schools:** add verified schools for the admission dropdown. Add and Edit School share the same form and require the school's ID; students do not need to enter it when suggesting a school. Review student suggestions here before making them available to everyone.
6. **Site Settings** lets you set the school name and logo under Branding, then edit About Us and Contact.
7. Add employees and prepare student records using the instructions below. Teacher accounts can be activated before or after class assignment.
8. **Academic Terms:** create a scheme and assign it to each program. In **Manage Classes**, choose the school year, saved academic term, branch, program, subject, teacher, section, and year level. Add students to the roster and save.

Public program listings also need public content such as a slug, display title and code, overview, and category. A program can remain available for admission without appearing in the public catalog.

The first administrator can manage all of these areas. Ordinary `admin` accounts can manage admissions, students, user photos, last schools, branch offerings, and site settings. Employee, teacher, class, program, and subject management require the protected administrator. The `registrar` role exists in the schema but does not currently have the same management permissions as `admin`.

## Admin dashboard and navigation

Administrators land on **Dashboard** after signing in. It shows admissions awaiting review, approved admission records, student and staff account totals, pending school suggestions, and the latest five applications. The admission overview breaks down records by status. Accounts with academic management access also see class, program, and subject totals and an **Add class** shortcut.

**Student updates** shows the latest ten saved student information updates, with names, programs, branches, and update times. Click an entry to review its admission or open an already-approved student's record. These notifications are saved in the database and shared by authorized administrators; opening the dashboard does not remove them. Updated admissions count toward **Admissions to review**.

Accounts with academic management access also see **Classes needing review**. The report checks connected Google Sheet rosters against saved students and enrollment, using the same rules as each class's cross-match page. It shows issue counts and links directly to the affected class. Switch the report category to view classes that could not be checked or have no connected spreadsheet. These states are kept separate from successfully checked classes.

**Manage Classes** shows a **Needs review** mark under each affected subject. Name-only warnings stay amber; other roster issues are red. Checks load separately so search, filters, and the rest of the page remain usable. Use **Refresh review** to read the latest spreadsheets again. Sheet snapshots can otherwise be reused for up to two minutes; saved student records and class membership are checked fresh each time.

The sidebar groups pages by task:

- **Students:** Admissions, Manage Students, and Manage Last Schools.
- **Academics:** Manage Classes, Manage Programs, Manage Subjects, and Manage Branch Programs.
- **People & Access:** Manage Employees, Manage Teachers, Manage Users, and Login History.
- **Website** includes a single Site Settings page for Branding, About Us, and Contact.

Each account sees only the links its role can access. Teachers and students continue to open their own class workspace after signing in.

## Create teacher and student accounts

Saving a profile does not automatically create a usable login account. There is no public **Create account** option on the login page.

Students and teachers can use the switch beside their profile picture to choose light mode (sun, left) or dark mode (moon, right). The browser remembers this setting for both classroom roles for one year. Public pages and the admin portal keep their usual appearance.

### Teachers

1. Open **Manage Employees** and add the teacher's employee record, including their real email address.
2. Set the employee role to **Teacher** and choose the correct employment status. Resigned employees cannot activate a new teacher account.
3. Open **Manage Teachers** and select **Send account setup email**.
4. The teacher opens the email and chooses a password. Saving the password verifies their email and creates the login account. If classes were assigned earlier, the account attaches to the existing teacher profile and retains those classes.
5. The teacher signs in at `/login` and opens **My Classes**.

A saved, eligible Teacher employee can also choose **Forgot password?** on the login page and enter their employee email to set their first password. This account-creation path is for teachers only. Admin, Registrar, and Non-teaching employee records do not receive teacher accounts through it. Non-teaching is an employee classification, not a portal login role.

**Assign classes before account setup:** Add/Edit Class lists saved, non-resigned Teacher employees, including those with no account or an unverified email. Pending setup is shown beside their names. Saving an assignment creates an employee-linked teacher profile without creating a login or password. Student enrollment and class lists do not depend on the teacher's email verification; the teacher must still verify their own email before accessing the portal.

For an existing database, enable pending teacher profiles once:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/updates/20261103_pending_teacher_accounts.sql
npx prisma generate --generator client
```

This only makes `teachers.user_id` optional; its unique account link and foreign keys remain, and existing records are preserved. New databases created from the current Prisma schema already support pending profiles.

### Students

New applicants begin at `/admission`. They select a branch and program, complete the form, and receive an application confirmation. This submission does not automatically create their login account.

After **Step 3: Student Information**, admission checks the first name, last name, and birth date against saved student records. A matching record opens an email confirmation step. The student enters the email already saved with the school:

- A pending applicant receives their admission review slip by email, with the saved submission reference or application ID and registrar requirements.
- A student with an assigned student number or approved admission receives a password setup email if they have no portal account. This includes bulk-admitted students whose admission is still Draft.
- A student who already has a portal account continues to **Forgot password**.

Unmatched email addresses do not receive a slip or setup link. Students can return to correct their personal details or contact the registrar if their saved email needs changing. The final submission also checks for an existing identity, so another email address or simultaneous submission cannot create a duplicate public application.

To activate a saved student's account:

1. Ensure the student has a saved **Student Number** and an admission for their branch. Administrators can add/import students through **Students → Admissions**. For a new public applicant, assign their student number through the admission's Edit page first.
2. The student opens `/admission`, chooses **Existing student**, selects their saved branch, and verifies their student number, email, first name, last name, and birth date against the saved record.
3. The student opens the emailed secure update link, reviews and saves their information, then sets their password.
4. The student signs in at `/login` using the saved email and new password.

Completing the secure update moves a draft admission to review. Administrators review admissions in **Students → Admissions**; approved records appear under **Students → Manage Students**.

Students with an admission **Under review** are asked to review their information each time they sign in. They can save corrections or choose **Continue to classes**. Saving changes the admission to **Updated**, creates a dashboard notification, and allows the student to return to classes. The admission still needs administrator approval. Continuing without saving keeps its current review status. Existing emailed student-update links also notify administrators after a successful save; approved students remain approved.

### Check who has an e-portal account

In **Students → Manage Students**, open **All e-portal statuses** and choose **With account**. This includes verified and unverified student accounts. Use **No account** to find students without a matching login. The **Contact & portal** column shows each result below the email address.

If you see **Check duplicate email**, review the matching records before helping the student sign in. Account ownership and enrollment status are separate. A former student can still have an account even though portal access requires an active student record and a verified email.

### Record a former student

1. Search **Manage Students** by student number. Edit an existing record to keep its class history.
2. For a missing student, open **Admissions → Add Student** and choose **Historical student**. Select **Graduated**, **Withdrawn**, **Transferred**, or **Inactive**. Use **Inactive** if the reason is unknown.
3. Choose the branch, program, and academic level. Enter the student number, first name, and last name. Leave unknown details blank.
4. Save the record. It appears in **Manage Students** under the selected status and skips the admission review queue. The system creates an approved admission for the academic details. It creates no portal account and sends no email.

In **Bulk Admit**, choose **Historical student** and set a default status. Each row requires only `Student Number`, `First Name`, and `Last Name`. Format student numbers as text to retain leading zeros. An optional `Student Status` column overrides the default for individual rows. You can include `Middle Name`, `Suffix`, `Email Address`, `Birth Date`, and `Gender` when known.

Changing an active student to a historical status ends their portal sessions and preserves their class records. If a student returns, confirm their identity with the registrar, open **Manage Students → Edit**, select **Active**, and complete the required profile fields. Use the existing student account setup process if the student has no login. A name alone cannot identify a returning student reliably when the saved birth date is missing.

For both regular and historical records, select **Verify** to check the spreadsheet without saving. Correct any listed errors and upload the revised file. Review the student details, then select **Save students**. Changing the file or admission details requires another verification.

### Regular Bulk Admit spreadsheet

In **Students → Admissions → Bulk Admit**, select the admission details that apply to every row, then upload your file. The modal includes the format instructions and an example:

| Student Number | Email Address | First Name | Last Name | Birth Date |
| --- | --- | --- | --- | --- |
| 000123 | student@example.com | Maria | Santos | 2008-05-21 |

Use the first worksheet, place these headers in its first row, and enter one student per row. All five columns are required. An optional `Gender` column accepts `Male` or `Female`.

- Accepts `.xlsx`, `.xls`, or `.csv`, up to **5 MB** and **999 students plus one header row**.
- Format student numbers as **Text** to preserve leading zeros. Use `YYYY-MM-DD` or real Excel date cells for birth dates.
- Student numbers and emails must be unique within the file and must not already belong to saved students. Import adds records; it does not update them.
- If a row fails validation, no students are imported. Fix the reported errors and try again.

Imports create draft admissions and do not send account emails. Students use the Existing student activation steps above afterward.

### Editing profiles and photos

**Admissions → Edit Student** allows administrators to save incomplete information; blank core fields retain their saved values. The approved-student editor in **Students** and public admission forms keep their required fields.

The Admissions table starts with **Updated**, then **Review**, **Draft**, and **Rejected**, with newest submissions first in each group. Legacy Submitted records appear under Review. Search, filters, and column sorting remain available.

Choose **Save Changes** to keep the admission's current status, or **Save changes and approve** to save the edits and approve a submitted, under-review, updated, or rejected admission together. Approval moves the record into **Manage Students**. Draft admissions must be submitted first.

A green **Verified school** mark beside **Last School Attended** identifies an existing verified school or a verified replacement selected from the dropdown. Changing school details clears the mark until they match again or another verified school is selected; changing attendance dates or school year keeps it.

In **Manage Last Schools**, filter records by **Pending**, **Verified**, or **Rejected**. Click a school's admission count to see its linked students, search their admission records, and select **Edit student**. In **Last School Attended**, type in **Find a saved school** and select a result directly from the dropdown to replace a duplicate suggestion with the correct verified school. Save the student to update that admission's school link; other students and the saved school's details stay unchanged. **Add Student** uses the same optional school search. The picker also supports the arrow keys, Enter, and Escape.

A rejected school is permanently removed when no admission records reference it. This applies immediately after rejection or after its final linked admission is reassigned or deleted. Draft and rejected admissions still count as links. Pending/verified schools remain, and a school's address is deleted only when no school, student, guardian, or branch uses it.

Install this database rule once for each database, including new installations after schema setup:

```sh
node script/cleanup-rejected-schools.mjs --check
node script/cleanup-rejected-schools.mjs
```

The check runs the cleanup and rolls it back. Applying it installs deferred database triggers and removes existing rejected orphan schools in one transaction, verifying that linked schools, admissions, and shared address references remain unchanged. The SQL is [prisma/updates/20261102_rejected_last_school_cleanup.sql](prisma/updates/20261102_rejected_last_school_cleanup.sql). To run the isolated PostgreSQL integration checks (all test objects roll back), use `node --env-file=.env --test tests/rejected-school-cleanup.integration.mjs`.

On the admission form, search the saved school list first. **Other — school not listed** appears only when the search finds no matches. If the list cannot load, retry loading it before choosing a school. Suggestions reuse a matching saved school when its identity is unambiguous, even when optional details were left blank.

Employee and student forms allow optional profile photos. With Cloudinary configured, upload JPEG, PNG, or WebP files up to **5 MB**. Saving without an image preserves the existing photo; removing it requires choosing the removal option.

**Manage Users** shows account emails and names from linked employee/student profiles. Its Edit page manages the account photo. It does not create accounts or change their email, role, or password. Edit profile information through the employee or student forms.

If an administrator changes a student's login email, the student must use the new address and verify it again. **Forgot password?** is available for existing accounts of every role.

## Connect Google Sheets

A class roster in ISMS and rows in Google Sheets are managed separately. Adding a student to a portal class does not add them to the spreadsheet.

### Configure the class spreadsheet service

1. Copy [script/app-script.js](script/app-script.js) into your Google Apps Script project.
2. In the project's Script Properties, add `API_SECRET` with a random secret.
3. Deploy it as a web app. The deployment account must be able to open the connected spreadsheets, and the portal server must be able to call it without an interactive Google sign-in. Requests are authenticated by the shared secret.
4. Add these settings to `.env`, using the deployment's `/exec` URL and the same secret:

   ```dotenv
   GOOGLE_SCRIPT_URL="https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec"
   GOOGLE_SCRIPT_SECRET="THE_SAME_VALUE_AS_API_SECRET"
   ```

5. Restart the app. When changing the script later, update the deployed version as well.

The URL must use HTTPS and must not include extra query parameters or a fragment. The service supports the `student`, `all_students`, `all_classworks`, and `class_roster` actions.

### Prepare and connect a class spreadsheet

Use the grading workbook layout expected by the script; an arbitrary spreadsheet with the same tab names is insufficient. Required tabs are **INPUT**, **REPORT**, and the worksheet names configured for the class's grading periods in **Academic Terms**. The legacy college preset uses Prelim, Midterm, Pre-Finals, and Finals, but these names and the number of periods are not required by the parser. See the script's `CONFIG` and row-reading functions for the shared INPUT and activity layout.

- Enable **INPUT!G7** to allow records in the portal. **INPUT!G8** controls excluded activities.
- Keep student numbers in **INPUT column F** identical to the saved portal numbers, including capitalization and leading zeros. Student names must also match the report without duplicates.
- Sign in as the assigned teacher, open **My Classes → a class → Overview**, and select the add/edit icon on the spreadsheet connection card to save the Google Sheets link.
- Open **Classwork** or **Grades** to view the records. Students see only their own records for classes they belong to.

Teachers can search the roster for their assigned class in **Students**. The **Grades** tab lets them export the enrolled students' grades. For live classes, selecting a matched student opens their activity record.

In **Grades**, select an enrolled student's name to view their individual activities and scores in the same layout as the student portal. Names open records only when their student number uniquely matches the class enrollment. Teachers can view all grading periods, including those hidden from students. **Back to grades** returns to the class summary.

**Additional Points (Added to Performance Task %)** appears in student activity records, including the teacher's individual-student view, when that student's spreadsheet value is nonblank. Zero is shown; blank values are hidden. These additions have no maximum score or pass/fail coloring. Redeploy the updated Apps Script to enable reading this column.

**Quarter notes:** In each quarter sheet, label the notes column `NOTE` or `NOTES` in the header (rows 1–3), then enter a note on the student's row. Classwork displays that student's note under the corresponding released quarter, even when it has no activities. Plain text preserves line breaks. Use `[Missing:Quiz 1][Reminder:Submit by Friday]` to display titled sections; ordinary text around these entries is also preserved. Notes are displayed as text, never HTML. Older script deployments continue to work without quarter notes.

Copy the updated script and deploy a new version to enable quarter notes and the batched INPUT metadata reads. Keep the deployment URL and secret unchanged. The optimization reduces repeated spreadsheet calls without caching student records or visibility settings across requests; Google service latency can still affect loading time.

If the wrong spreadsheet is connected, open **Overview → Edit Google Sheets link → Remove link**. The dialog slides to a confirmation step. Type the exact class code followed by `/remove-link`, for example `CLS-15/remove-link`, then choose **Confirm removal**. **Back** returns to editing and keeps the link draft. Removal disconnects the portal's grades and classwork until another link is added; it keeps the Google Sheet itself. If the saved link changed in another tab, reload the class before removing it.

Spreadsheet errors include instructions for the detected problem:

| Problem | What to do |
| --- | --- |
| Spreadsheet access is restricted | Share the spreadsheet with the Google account running the Apps Script deployment. Making a sheet public is not necessary when that account has access. |
| Spreadsheet service requires Google sign-in | Ask the administrator to check the Apps Script deployment URL and web app access settings. The portal must be able to call it without an interactive Google sign-in. |
| Connection is unauthorized | Ask the administrator to check that the portal's shared secret matches the Apps Script `API_SECRET`. |
| Duplicate or incomplete INPUT records | Correct duplicate student numbers/names or complete missing identities. The roster cross-match remains available for diagnosing these rows when G7 is enabled. |
| INPUT!G7 is disabled | Enable **View Records in Web Portal** at `INPUT!G7`, then refresh. Hidden records are not read or sent to the portal. |
| Spreadsheet could not be opened | Check the saved link and that the file still exists. An ambiguous Google error is not treated as proof that the file is private or deleted. |

Copy the updated [script/app-script.js](script/app-script.js) to Apps Script and deploy a new version to enable the detailed errors. Older deployments can still return a generic failure. Refresh the affected portal tab after correcting the problem.

Teachers can release or hide each configured grading period independently through **Overview → Student record visibility**. Hidden periods are withheld from student classwork and grades; the final average and equivalent are also hidden while any configured period is hidden.

Student **My grades** lists enrolled classes by school year and academic term. Live grades come from the teacher’s connected spreadsheet. Published grades come from the database, including during corrections. Each student sees only their own results. The teacher’s visibility settings apply to both sources. Final averages, equivalents, and overall notes stay hidden until all periods are released.

My Grades shows all enrolled subjects, grouped by school year and term with the newest first. Open **Filters** to choose a school year, term, or individual subject, then select **Apply filters**. Use **Clear filters** to return to all grades. The subject list appears first. Each grade appears as its source responds, and a spreadsheet error stays with the affected subject. On a phone, expand **Grading periods** to see individual scores. Use **Refresh grades** to check for updates.

Select **Download PDF** on **My grades** to download the subjects matching the current filters. Clear the filters first for a full report. The PDF groups subjects by school year, year level and term, with separate pages for different branches and programs. Only visible equivalents are included. This preliminary evaluation is for personal reference. It contains personal information, so keep it private.

The PDF uses the school logo from **Site Settings** in the header and as a centered watermark at 10% opacity on each page. If the logo is unavailable, the report still downloads.

The server uses Calibri Regular and Bold from the Windows Fonts folder when available. On other hosts, provide licensed `calibri.ttf` and `calibrib.ttf` in `private/fonts/` before building, or set `CALIBRI_FONT_DIR` to their directory on the running server. The folder is ignored by Git. If either font is missing, the PDF uses the bundled Roboto Condensed fonts.

The portal checks student identity, enrollment, spreadsheet mapping, and period visibility after each live grade request. To speed up Google Sheets reads, deploy the updated [Apps Script](script/app-script.js) at the existing URL. The optional `gradesOnly` flag skips activity worksheets for My Grades. Earlier deployments still work and send the full student record.

Student **To-dos** lists only activities without a recorded score from classes marked **Ongoing**, grouped by subject. Each task shows its grading period, category, and points and links to that class's Classwork tab. Zero scores and recorded values such as ABS or INC are excluded, along with Additional Points. Only the signed-in student's records and released periods are used. Classes in Grade finalization or Locked status are excluded. Use **Refresh** to reload records; unavailable classwork appears in a separate expandable notice so it is not mistaken for having no tasks.

### Add class students

In **Manage Classes**, use the labeled Branch, School year, Year level, Program, Term, and Status dropdowns to narrow the table. Selected filters are highlighted in violet. Desktop search and filters share one row; scroll the filter strip to reach more options, with **Clear** kept on the right whenever filters are active. On mobile, open **Filters** to view the controls and active-filter count. Changing or clearing filters preserves your search, sorting, and chosen page size and returns the table to its first page. The table shows the school year and term together in one column. Student profile thumbnails show each name on hover or keyboard focus, with pastel initials when a photo is missing and a `+N` badge for the rest of the roster.

Class rows are grouped by **School year → Academic term → Year level → Program**. The newest year, highest term position, and highest year level appear first. Programs are alphabetical by code. Column sorting applies within each group. A group's heading repeats when its records continue onto another page.

Every class receives a permanent reference such as **CLS-15**. Search by this code or filter by status. Use **Ongoing** during instruction and **Grade finalization** while accepting late work and checking grades. Save the class and check enrollment before selecting **Locked** in Manage Classes.

Teacher and student **My Classes** use the same grouping and order as Manage Classes. Within a group, subjects appear alphabetically. Classes with the same subject are ordered by status, starting with **Ongoing**, then **Grade finalization**, then **Locked**. Every card displays its class code and status. Search by class code, subject, or program, or combine the school year, term, year level, program, and status filters.

In Add/Edit Class, search for saved students by name or number and select a dropdown result. The selected roster shows their names and photos, with a remove button.

In **Add Class** or **Edit Class**, choose **Upload Excel → Download roster template**. Use the first worksheet with **Student Number**, **Last Name**, **First Name**, and optionally **Middle Name**. Keep student numbers as text to preserve leading zeros. If you include a middle name, it must match the saved record. Leave it blank or omit the column if unknown. Choose **Validate students** to review each match, then **Save selection**. Unresolved rows are skipped and existing selections are kept. Save the class to apply the roster.

### View a class and compare its student lists

Click a subject in **Manage Classes** to open **Class view**. The enrollment count appears beside the teacher’s name. Search the roster by name or student number. The table shows student numbers, names, and grade equivalents. Select **Show grades** beside **Equivalent** to reveal the configured grading periods and final averages. On narrow screens, swipe across the table to see more grades. Select **Hide grades** to collapse those columns. Live grades match by student number. Archived grades link directly to the saved student record. Expand the grade columns to see available scores and overall notes.

Expand **Class details** to edit a live class, change its status, or open cross-match. **Needs review** shows how many roster entries need attention.

#### Publish or correct official grades

1. In **Manage Classes**, choose **Locked** or open **Class details → Archive sheet**. The portal reads the existing Apps Script `all_students` report. No script changes are required for archiving.
2. Choose **Validate grades**. Review the roster, period grades, average, equivalent, and overall note. Resolve missing, duplicate, or invalid records. Check name differences and any sheet rows excluded because the student is not enrolled. Acknowledge warnings only after reviewing them.
3. Choose **Lock and archive**. The portal rechecks the source and enrollment. If anything changed, review the new preview. Saving the grades and locking the class happen in one transaction.
4. Open **Class details → Archive history** to check the saved results. Deleting or changing the spreadsheet no longer affects the official grades. Activities, individual scores, and per-period notes are excluded. Cross-match still needs the original sheet when explicitly opened.

**Older classes** marked **Archive required** need a first upload. In **Class details → Upload grades**, download the prefilled template. On the first worksheet, supply **Student Number**, **Last Name**, **First Name**, optional **Middle Name**, and **Equivalent**. Keep student numbers as text. Use the portal grading scale or **INC**. Period columns follow the class curriculum. Leave unavailable periods, **Average**, and **Notes** empty. Missing scores remain unknown. Include one row for every enrolled student and remove unrelated rows. Upload an XLSX, XLS, or CSV file up to 5 MB and 2,000 students, then validate and confirm.

**Corrections** require an Admin or Super Admin. Change **Locked** to **Grade finalization**, enter a reason, and correct the source. Submit the full roster again. Compare **Official** and **Proposed** values for each changed field. Expand **View full roster** to check unchanged students. For file corrections, download the template with the official grades filled in. Omit an optional column to keep its values. Blank cells in a supplied column clear those values after a warning.

The first version saves every student. Later versions save only the period grades, average, equivalent, or overall note that changed for each student. For example, correcting one midterm score adds one student revision and one period score. The other scores carry forward. If nothing changed, choose **Re-lock and keep** to keep the existing version. The class roster remains protected. The previous grades stay official until the new version saves.

**Archive history** shows how many records were saved and how many carried forward. Opening a version shows the entire class as of that publication. Earlier full archives remain readable. Keep all versions because later ones depend on earlier records.

**Permissions** allow Admin and Super Admin to manage classes and publish grades. Registrar can view and export grades, inspect cross-match, and upload the first file for an already locked class. Only Super Admin can open the source spreadsheet from the portal. Assigned teachers can connect or replace links on unlocked classes. Google Drive sharing remains separate.

#### Export grades and check the roster

Use **Refresh grades** beside the roster search after spreadsheet changes. Choose **Export → Excel (.xlsx)** to download every enrolled student, including students outside the current search or page. The first columns are **Student number**, **Last name**, **First name**, and **Middle name**. Suffixes appear with the last name. Missing middle names stay blank. Grade uploads accept these columns or the combined **Student Name** column from older templates. The workbook includes grades and a separate sheet of class details. Missing matches and unavailable grades are labeled explicitly. Student numbers retain their leading zeros. Enrollment remains visible and exportable if the spreadsheet cannot be loaded.

Admin, Registrar, and Super Admin can open **Class details → Google Sheets cross-match** to compare the connected spreadsheet with the database. This reads names from **INPUT column B** and student numbers from **column F**, starting at **row 11**. It does not depend on the REPORT tab, so you can investigate roster problems even when the grade summary fails. Enable **INPUT!G7** to allow the roster to be read.

The comparison matches exact student numbers, preserving capitalization and leading zeros. Database names display in the sheet's **Last name Suffix, First name Middle name** format. Name checks compare the last name and complete first name, including every word of a multiword first name. Middle names and common suffixes such as Jr., Sr., II, and III do not cause false differences when they are omitted or placed differently in the sheet. Comparison ignores capitalization, extra whitespace, and spacing around the comma, while keeping compound surnames, given-name words, and accents. **Name differs** stays amber; other issues are red.

Use **Sheet roster** to see every row, **Flagged** to investigate issues, **Matched** to check successful matches, and **Missing from sheet** to see enrolled students without a matching number in the spreadsheet. The review total counts each flagged row once and adds any missing students. Use the result filter to narrow the list by issue, or search by name, student number, or sheet row.

- Click a database student's name or photo to open their saved record.
- **Not enrolled in this class → Enroll** adds that saved student to the current class.
- **Not found in database → Admit** opens the admission form over the comparison with the student number and class details filled in. Confirm the name and number. For former students choose **Historical student**, then **Save and enroll** to save both records together or **Save only** to skip enrollment. For a regular admission, save the form and then select **Enroll**. The comparison refreshes in place. Clear the **Not found in database** filter to see the saved student.
- **Missing from sheet → Unenroll** removes only that class membership after confirmation; the student record is kept.

Actions recheck the current spreadsheet and database before saving. Duplicate or ambiguous identities cannot be enrolled automatically. An administrator can reopen an older locked class to fix enrollment before its first archive. Published rosters remain protected. **Refresh** reloads the comparison. These actions never change the Google Sheet.

Teachers can open activity records while the class is live. Archived results contain grades and overall notes only.

Existing Apps Script installations must copy the updated [script/app-script.js](script/app-script.js) and update their deployed version to enable the new `class_roster` action. Keep the same deployment URL and shared secret.

## Useful commands

Run these from the project root:

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npx prisma generate --generator client` | Regenerate the database client after schema changes. |
| `npx prisma studio` | Open the editor for the currently configured database. |
| `npm run lint` | Check code style and lint rules. |
| `npm run typecheck` | Check TypeScript types. |
| `npm test` | Run the tests in `tests/*.test.ts`. |
| `npm run build` | Create a production build. |
| `npm start` | Run a completed production build. |

Run `npm test` from the project root. The tests use sample records and isolated services, so you can run them without a database or Google account. For a single suite, run `npx tsx --test tests/class-grade-order.test.ts` with the desired filename.

Import pure functions directly in tests. For server modules, use `loadModule` from `tests/load-module.ts` and pass an explicit map of dependencies. The loader compiles each file once and creates a fresh context for each call. Unmocked imports fail the test. `loadAppsScript` runs the local script against sample spreadsheet data.

Production builds need network access to download the configured Google fonts. For deployment, provide the environment settings to your host, use an HTTPS `APP_URL`, prepare the database and its SQL protections separately, then run the build and start commands. `npm start` uses production cookies, so serve production through HTTPS.

## Common problems

| Problem | What to check |
| --- | --- |
| Database connection fails | Confirm `DATABASE_URL`, database availability, credentials, and the connection's SSL settings. |
| A table or column is missing | The database does not match the application schema. Apply the appropriate reviewed upgrade and regenerate the Prisma client. |
| Login reports a missing or short secret | Set `JWT_SECRET` to a generated value of at least 32 bytes, then restart. |
| Verification or setup email does not arrive | Check the spam folder, provider credentials, sender authorization, and `APP_URL`. An old `SMTP_HOST` setting overrides Resend. |
| A branch has no available programs | Assign offerings through **Manage Branch Programs**. |
| A program has no subjects in Add Class | Assign subjects to it through **Manage Programs**. |
| Teacher account setup is unavailable | Check the saved employee email, Teacher role, employment status, and any conflicting existing account. |
| No classes appear | Save a class assignment for the teacher and add the student to its roster. Check the selected school-year and term filters. |
| Class grades or classwork are unavailable | Check the script deployment, matching secret, spreadsheet access and layout, INPUT!G7, exact student number, and teacher period visibility. |
| A school is missing from the admission dropdown | Only verified schools appear. Search its name or location; if no matches remain, choose **Other — school not listed**, or have an administrator add/verify it in **Manage Last Schools**. |
| A photo upload fails | Confirm the Cloudinary cloud name and credentials belong to the same account. Check the file format and size. Photos can be left blank. |

## Where to find the code

| Location | Contents |
| --- | --- |
| `app/(public)/` | Public website, admission, account recovery, and verification pages. |
| `app/login/` | Login page and sign-in action. |
| `app/portal/` | Management pages and teacher/student workspaces. |
| `components/portal/` | Shared tables, forms, profile photos, and toast feedback. |
| `components/classroom/` | Class cards, banners, navigation, and grade displays. |
| `lib/` | Shared utilities and feature services, grouped by purpose. |
| `prisma/schema.prisma` | Current database models, relationships, and enums. |
| `script/app-script.js` | Google Sheets classwork and grade API. |
| `tests/` | Automated tests. |

For common customization, edit [lib/portal/classroom-colors.ts](lib/portal/classroom-colors.ts) for class banners and student thumbnail colors. [lib/utils.ts](lib/utils.ts) contains shared text sanitation, capitalization, optional `N/A` handling, and school-year generation. School years are generated as dropdown options rather than maintained in a separate table.

### Reusing existing code

Before adding another helper or component, check these shared pieces:

| Need | Existing code |
| --- | --- |
| Admin page title, description, actions, and back link | Use `PortalPageHeader` or `PortalFormPage` from `components/portal/page-header.tsx`. The admin layout's `PortalHeaderProvider` and `PortalHeader` display them in one compact top bar; classroom pages retain their inline heading. New pages supply their own `title` and `description`, with optional action children. |
| Search, filters, sorting, and pagination | `components/portal/interactive-table.tsx` handles table controls. Use `SearchField` from `components/portal/search-field.tsx` for a standalone search box. |
| Page headings and account forms | `components/public/page-header.tsx` renders public page headings. `components/auth/account-card.tsx` and `password-setup-form.tsx` share the account layout and password fields. |
| Admission and student records | `lib/admission/student-fields.ts` maps public and editor fields. `records.ts` defines the database selections. Both admin editors use `managed-students.ts` and both tables use `components/portal/student-columns.tsx`. |
| Class lists and updates | `lib/classes/grouping.ts` controls ordering and filter choices. `student-preview.ts` prepares card and table data. `cache.ts` lists the pages refreshed after class changes. |
| Server actions | Public account actions live in `app/(public)/auth-actions.ts`. Portal account and academic actions live in `app/portal/account-actions.ts` and `app/portal/academic-actions.ts`. Admissions and class pages have their own action modules. Export explicit async functions from these files. |
| Branch/program or program/subject selections | `components/portal/assignment-form.tsx`; `readFormRecordIds` in `lib/utils.ts` validates selections, including explicit clear-all submissions. |
| Form drafts, save notifications, and return navigation | `usePortalFormFeedback` in `components/portal/toasts.tsx`; modal forms can use `usePreservedFormDraft` without navigating. |
| Student address and guardian updates | `lib/admission/student-relations.ts`, called inside each authorized update transaction. Shared records are copied before editing. |
| Admission status labels, ordering, and update notifications | `lib/admission/status.ts` shares labels and priority. `lib/notifications.ts` writes update events inside the student save transaction and reads the protected dashboard feed. |
| Teacher account setup tokens | `lib/teachers/password-setup.ts` shares issuance, cooldown, and failed-delivery cleanup. Admin setup and password recovery retain their own eligibility checks, responses, and link lifetimes. |
| Optional profile uploads | `lib/users/profile-image.ts` shares validation, upload preparation, and cleanup across account, employee, and student forms. |
| Calendar, grade columns, and visibility | `lib/academics/calendar.ts` projects saved term definitions; `lib/classes/presentation.ts` builds grade columns and parses notes; `period-visibility.ts` projects released grades. |

Keep permission checks and flow-specific validation at their entry points. Shared persistence helpers assume their caller has authorized the operation. Student-facing grade responses must keep explicit field projections so hidden grades and raw spreadsheet data cannot bypass visibility settings. Use the raw form reader for passwords and signed tokens; text sanitation is for editable record fields.
