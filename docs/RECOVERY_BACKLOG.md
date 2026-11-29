# SCBA Hydrostatic Production Preflight

## SCBA mask fit testing — local feature work

- Added a Personnel workspace for searching and selecting members, entering
  pass/fail and mask size, and atomically saving sessions. A session retry uses
  the same identifier and payload, including after a same-tab reload; a
  conflicting retry is rejected. History is append-only through the provided
  application RPC. Personnel managers can see department history; active
  members can see their own results and session details.
- Added searchable, paginated history on the Personnel roster and member
  profile, and a report with latest or historical results, member/date filters,
  no-test and overdue status, printing, and CSV. Failures are identified as
  requiring action rather than Current. As requested, the annual due date is
  shown without introducing a due-soon threshold. Report status and future-date
  validation use the existing `America/Chicago` convention. This is disclosed
  in the report; departments in other time zones may see a different local date
  because there is no department time-zone setting. Records are separate from
  training.
- Migration `20261122230000_scba_mask_fit_testing.sql` adds the session and
  result tables, indexes, composite department relationships, RLS, an atomic
  idempotent save RPC, and a paged read RPC. No existing policy is changed.
  It was applied to Production on 2026-11-23; the application release remains
  incomplete, as detailed below.
- Files: `app/personnel/page.tsx`, `app/personnel/[id]/page.tsx`,
  `app/personnel/scba-mask-fit/page.tsx`,
  `components/personnel/MaskFitSessionForm.tsx`,
  `components/personnel/MaskFitHistory.tsx`,
  `components/reports/ReportsWorkspace.tsx`, `lib/scba-mask-fit/`,
  `lib/reports/scba-mask-fit-report.ts`, `lib/reports/registry.ts`,
  `lib/reports/server-runner.ts`, `lib/reports/types.ts`, and the migration.
- Validation: 11 focused fit-test tests and TypeScript passed, including
  Central Time midnight, year boundary and daylight-saving transitions.
  Focused lint passed with 13 pre-existing report-runner warnings, and an
  isolated webpack Production build passed. Repository-wide lint failed with
  89 errors and 150 warnings, the same totals as the unchanged release
  baseline. The broad report suite had 46 passes and 13 drug-box/pediatric-bag
  failures; the same 13 failures occurred on the unchanged release baseline
  (also 46/59).
- A separate local Supabase instance restored an existing local schema only,
  with synthetic members and departments. The migration applied locally and
  transaction-rolled-back assertions using the restored helpers and RLS
  confirmed multi-member saves, identical and conflicting retries, historical
  preservation, duplicate and cross-department rejection, manager access,
  each member's own history, unauthorized save denial, cross-department read
  denial, history search and unchanged training-table counts. The fixture
  required test-only grants, a prerequisite composite index, and foreign-key
  names matching the app's query hints; it is not proof of Production ACLs or
  policies.
- Safari against the isolated app successfully searched and added two members,
  excluded an already-added member from search, saved one session with a
  failure/small mask and a pass/large mask, and showed the records in
  department and individual history. Expanding a result showed its mask size,
  tester and session reference; the session drill-down showed both members.
  The latest report showed failed, current, overdue, and untested members; the
  historical report preserved old and new results, and combined member/date
  filters worked. A downloaded CSV contained the expected dates, results,
  sizes, tester, session, due date and status.
  The isolated member page showed no training and zero training hours after
  saving; training tables also remained empty.
- A simulated uncertain response after a successful RPC commit, followed by
  the same authenticated retry, returned one session and two unique member
  results while preserving the previous history. On a synthetic 201-member,
  2,700-result local department, personnel/session filters, six-page retrieval,
  latest and history reports returned all expected unique records. After
  optimizing the history RPC to apply explicit manager-or-self access within a
  narrowly scoped security-definer query, repeated API timings were about
  65-75 ms for history/report retrieval. The original security-invoker join
  timed out at the local API's 8-second statement limit against the restored
  schema; it is superseded by the updated function and reverified locally.
- A fresh isolated database test applied the complete updated migration and
  verified manager access, member-only access (including denial when a member
  searches for someone else), unauthenticated denial, and cross-department
  isolation. It added 225 synthetic members, 12 sessions and 2,700 results,
  then verified six-page pagination without missing or duplicate result IDs,
  the session filter, and the 12-record member filter. No Production database
  connection or change was used for this test.
- Earlier Production compatibility check (2026-11-23; superseded by the
  subsequent inspection below): **not verified**. The installed
  Supabase CLI is 2.114.0. `supabase db dump --help` offers `--linked` and a
  default schema dump, but no `--schema-only` flag or guarantee that linked
  dump avoids login-role initialization; it was not run. The established
  `db query --linked` route can initialize/update a database login role, so it
  was not used.
- Supabase documents a separate Beta Management API endpoint,
  `POST /v1/projects/{ref}/database/query/read-only`, which executes as
  `supabase_read_only_user`; the endpoint is intended to enforce read-only
  access. It requires the `database:read` OAuth scope or a fine-grained token
  with `database_read`. The installed CLI has no command for this endpoint.
  `supabase projects list` succeeded using existing CLI authentication but
  establishes only project-metadata access, not this database-read scope. No
  authorized direct client or verified token scope was available through the
  established workflow; the shared Supabase browser pages were at sign-in and
  browser inspection timed out. No new credential, connection, or tool was
  set up.
- At that earlier stage, no Production SQL query had been executed. Production tables, grants, RLS
  policies, and helper-function definitions remain uninspected, including
  dependencies on `departments`, `members(id, department_id)`,
  `can_manage_personnel(uuid)`, and `auth.uid()`. No specific live conflict is
  established; compatibility was a release blocker at that stage.
- Follow-up scope check (2026-11-23): `supabase projects list` again
  succeeded, confirming metadata access only. CLI 2.114.0 has no command for
  `database/query/read-only`, and the shared Supabase dashboard page could not
  be inspected (browser bridge timed out). The CLI’s stored credential was not
  read, copied, or exposed, and no query was sent. Therefore whether the
  existing account/session has `database:read` / `database_read` is unknown;
  that permission is not verified for the current session. Stop here rather
  than requesting broader access or using another credential or connection.
- Earlier release-plan clarification (2026-11-23): the feature is new, with no
  historical mask-fit records to import or backfill. The migration creates
  separate empty mask-fit session/result tables and contains no data
  backfill; it does not alter SCBA cylinder or hydrostatic testing structures.
  Existing departments and personnel are referenced, not rewritten. Isolated
  report tests cover personnel with no recorded test, and the fresh-database
  migration/security tests begin with empty mask-fit tables. Production had
  not yet been queried at that stage. Confirm clean empty-history behavior on
  the deployed feature before customer onboarding.
- Production release attempt (2026-11-23): the authorized linked CLI catalog
  inspection found the required `departments` and `members` columns, a unique
  `(id, department_id)` member index, required helpers and authenticated
  access; the new table names did not exist. Migration `20261122230000` was
  applied alone and CLI migration repair reported its version as applied. The
  subsequent empty-history query found four departments, zero mask-fit
  sessions and zero results. An independent migration-list verification
  failed because concurrent CLI invocations rotated the temporary login-role
  password. A subsequent sequential catalog query confirmed migration version
  `20261122230000` recorded as `scba_mask_fit_testing`.
- Release validation after dependency restoration: 11 focused tests and
  TypeScript passed; focused lint had zero errors and 13 existing warnings.
  On resuming the interrupted release, no build process was running. One
  `npm run build` compiled and passed its TypeScript phase but failed during
  page-data collection for `/apparatus`: this worktree has neither
  `NEXT_PUBLIC_SUPABASE_URL` nor `NEXT_PUBLIC_SUPABASE_ANON_KEY` set and has no
  local `.env` file. A subsequent build passed using only the two required
  values supplied to the build process from the main worktree's existing
  `.env.local`; the URL was verified to match the Production project. No
  environment file was added to this worktree. No synthetic Production
  mask-fit records were created.
- Production deployment (2026-11-23): feature commit
  `dc11275aa3f32839f9b6027cf9c03999014348f9` was pushed to
  `feature/scba-mask-fit-testing`. An exact clean snapshot of that commit was
  deployed to the existing Vercel Production project as
  `dpl_DK2hnnUWHCmiT83MeczCjGnoC8dL`; Vercel reports READY and the
  `redlinefirehq.com` alias. The homepage returned HTTP 200 and the mask-fit
  workspace redirected an unauthenticated request to login. Authenticated
  Production workflow, history, reporting, and isolation checks remain
  unverified; no fake Production records were created.
- The feature is deployed from its branch snapshot but is not yet in GitHub
  `main`. A subsequent automatic Production deployment from the older `main`
  can replace this feature; integrate the reviewed feature branch into `main`
  through the approved release workflow before the next such deployment.
- Outstanding: actual print output is intentionally deferred. Verify the
  Central Time limitation is acceptable for departments outside that zone.
  Separate browser tabs create independent session identifiers; idempotency
  protects repeated submissions of the same session, not two independently
  created sessions.

## Department training assignments label release

- Renamed the department-wide overview heading from **Assigned Training** to
  **Department Training Assignments**. **My Assigned Training** and the
  existing training review sections and behavior remain unchanged. No
  permissions or database migrations are included.
- Final validation: 81 training tests, TypeScript, and an isolated webpack
  Production build passed. Changed-file lint reported no errors and two
  existing unused-variable warnings.
- Application commit `d20ca0cd6adb1c198ed4d5d26145c6172c104c81` reached READY
  as deployment `dpl_3yYcGHPrPP5beeK2QRXX2Y1fnW9v`, aliased to
  `https://redlinefirehq.com`. The unauthenticated Training route redirects to
  login. A fresh VS Code integrated-browser connection timed out, so the
  heading has not been visually verified in an authenticated session.

## Personnel history and training layout follow-up

- The personnel member profile is a full page, not a modal. Its Training
  History now has an independently scrollable, keyboard-focusable region,
  sized for six desktop rows and limited to 60vh on mobile. Records remain
  newest-first and all records and details remain available. No modal was
  introduced or resized; the profile page continues to scroll normally.
- Both member and management training views place the existing department
  summary immediately before My Assigned Training. The management view now
  shows its existing empty assignment state when no assignments exist. The
  existing second metric is **Training Events** (event count), not Training
  Event Hours; its label and calculation were intentionally preserved.
- Local validation: 81 training tests passed, including layout regression
  checks; TypeScript and an isolated webpack Production build passed. Lint
  had no errors and three pre-existing warnings. A read-only aggregate found
  Cedar Bluff members with more than six event attendance records, but this
  does not verify their rendered profile or scrolling.
- Application commit `db021bc091c068221c5fd7ae8ebff4d23da92cce` was deployed
  as `dpl_7qWqyUaVjo2uUSpAKh3ihS21jJrf` (READY, aliased to
  `https://redlinefirehq.com`). The unauthenticated Personnel and Training
  routes redirect to login. A fresh VS Code integrated browser connection
  timed out, so authenticated Cedar Bluff visual verification and actual
  scrolling through more than six records remain outstanding. Next: use a
  Cedar Bluff member with more than six completed records to verify the
  history scroll, and confirm the Training page order.

## PPE expiration reporting follow-up

- The PPE inventory report displays the existing stored expiration date beside
  the item and assigned member/location. Missing dates show `N/A`; no dates,
  expiration classifications, inventory records, or schema were changed.
  The same columns and rows are used for printing and the new desktop CSV
  export. Mobile cards also show the date and assignment.
- Existing report period filtering remains in effect: items with activity
  outside the selected period can be excluded. A read-only Production aggregate
  found one dated Cedar Bluff PPE item, with activity within the last 30 days.
- Validation: 29 focused report tests passed, including print rendering, CSV,
  missing dates, member associations and department isolation; TypeScript and
  an isolated webpack Production build passed. Changed-file lint passed with
  nine existing warnings and no errors. The broader report suite had 13
  drug-box/pediatric-bag failures; the same 13 fail on the unchanged `4370ecb`
  baseline (47/60 passed with this change; 44/57 on baseline).
- Application commit `b23b63aa6db05d1404b61b8dd1639b784c70fe20` was
  deployed to Production as `dpl_74Es5gfUik4HEJ3UNgfBHqy4nfKF` (READY,
  aliased to `https://redlinefirehq.com`). The unauthenticated reports
  route redirects to login. A fresh VS Code integrated browser connection
  timed out, so authenticated Cedar Bluff screen, print and download
  verification remains outstanding. Next: in an authorized Cedar Bluff
  session, run the PPE report with a suitable date range and verify the
  displayed, printed and exported item, assignee and expiration date.

## Status — 2026-11-22

- After the nulls-last ordering fix was deployed, the user refreshed the
  authenticated Production Deficiencies page and confirmed
  `DEF-2026-0243` appears under All. This confirms visibility of the existing
  record; it does not verify a new end-to-end deficiency submission or
  backfill the new hydro-result link.
- Follow-up screenshots show the desktop All and Open filters on the same
  Deficiencies page. All displays six undated, unknown-status records first;
  Open excludes them and displays `DEF-2026-0243` first. Both filters operate
  on the same fetched rows; All does not exclude the deficiency. A read-only
  check under the reporter's RLS context reproduces its positions: seventh
  under the original All ordering, first under Open, and first under the
  deployed nulls-last All ordering. The screenshot showing old ordering was
  taken after deployment; an already-loaded page may retain the prior client
  bundle, but this was not verified. Refreshing and visually confirming All
  remains necessary. The existing deficiency was not modified.
- Hydrostatic follow-up: Production deficiency `DEF-2026-0243` exists,
  belongs to Cedar Bluff, and is linked to cylinder `CB-CYL-005`; it has
  category SCBA, Open status, Critical priority and history. The reporting
  member can read it under Production RLS. Six undated deficiencies sorted
  ahead of it, placing it seventh in the scrolling list; sorting null report
  dates last places it first in a read-only test. This is a demonstrated
  visibility problem, not proof of exactly what the browser displayed.
  The existing record has no direct hydro-result reference because the
  original feature did not persist one.
- Follow-up changes match flow-test result colors, sort undated deficiency
  records last, and add an optional, department/cylinder-checked FK linking
  future hydro deficiencies to the failed result. The ordinary deficiency
  workflow remains in use; the cylinder is marked Out of Service only if
  selected. If that optional update fails after insertion, the UI links to
  the saved deficiency and prevents resubmission. Existing records are not
  automatically backfilled or duplicated. Migration
  `20261122210000_scba_hydro_deficiency_link` is additive.
- The follow-up migration and its ledger entry were applied atomically to
  Production. The composite FK, context check and validation trigger were
  verified; the original deficiency remains present and unchanged, with a
  null new result link. Linking that existing record to its identified test
  remains outstanding; no duplicate deficiency was created.
- Follow-up application commit `7647a4ebfaa464c843f31635b4557c1a421e1af4`
  reached READY as Vercel deployment `dpl_FnzqtgGp2PPKUqG3qzhPM1rtM6Mc` and
  was assigned `https://redlinefirehq.com`. A fresh integrated browser page
  also timed out, so actual list appearance and the end-to-end Cedar Bluff
  workflow still require verification. The database ordering test alone does
  not establish what the user sees.
- Validation: 73 focused tests, TypeScript, PostgreSQL 17 synthetic hydro and
  deficiency tests, and an isolated webpack production build passed. Full
  changed-file lint reported four errors and three warnings, all independently
  reproduced against the unchanged baseline in the two deficiency pages;
  remaining changed files lint clean. The VS Code browser connection timed
  out, so live list appearance, visual styling, and a real authenticated
  Cedar Bluff end-to-end run remain unverified.
- SCBA application commit `2d4a1b8d69f52b4959e3263416dbfb27a980c2f9`
  was pushed to `main`. Vercel Production deployment
  `dpl_JAYGaLgJCCgMQpxoCipyjQNXYmad` reached READY and was assigned
  `https://redlinefirehq.com`. The unauthenticated hydro route redirected to
  login as expected. The VS Code integrated browser failed to connect
  (`browserType.connectOverCDP: Timeout 30000ms exceeded`); Safari's window
  did not expose a verified URL or accessible content. Therefore Cedar Bluff
  access and end-to-end sessions, corrections, deficiency creation, live
  attachment workflows and cross-department isolation were not verified in
  Production. Next action: use an authorized Cedar Bluff session and test
  those workflows and permission boundaries without altering unrelated data.
- Production migration `20261122190000_scba_hydrostatic_testing` was applied
  with its migration ledger entry in one transaction on project
  `dkyjtocanutceafywdcd`. Post-apply checks confirmed all five tables have
  RLS enabled, the four user-visible tables require the department/testing
  permission helper for reads, authenticated users have only SELECT table
  grants, and anonymous users cannot execute the hydro functions. The private
  attachment bucket has the expected MIME restrictions and 15 MiB limit.
  All 73 existing cylinder rows matched the protected pre-migration snapshot
  exactly; no hydro sessions, results or attachments existed immediately after
  migration. Live browser, Cedar Bluff and Storage workflow verification
  remain outstanding; the isolated Storage test is not a live test.
- Rollback requires preserving any hydro records and Storage objects created
  after release and reconciling cylinder dates before removal; reverting the
  application alone does not undo cylinder updates. The scoped snapshot is
  not a restore-tested full backup.
- The entries below retain the historical sequence of preflight findings;
  references to an absent migration, unapproved login initialization or a
  mandatory physical-backup gate describe earlier states, not current status.
- Latest user instruction supersedes the earlier requirement to stop solely
  because Supabase physical backups/PITR are absent. Deployment is instead
  conditional on an additive, data-preserving migration and required security
  checks; the user requested a scoped logical export where possible.
- Migration review: application creates a unique index on the existing cylinder
  table, five new hydro tables, a new private bucket, policies, functions and
  grants. It does not update or delete existing cylinder rows when applied.
  Its grants/revokes affect the newly created hydro objects. New foreign keys
  prevent deletion of a cylinder once referenced by hydro history; the index
  may require a table lock. After deployment, the RPC deliberately updates
  tested cylinders' hydro dates and updated timestamps and creates history;
  corrections update results but retain correction snapshots. Rolling back the
  app does not undo these changes. Dropping hydro objects or restoring old
  snapshots after use would lose hydro history/attachments or overwrite newer
  customer updates; no such rollback has been executed.
- A restricted local snapshot was captured through the authorized linked CLI
  before migration at
  `/Users/adamsmith/.copilot/session-state/559711e4-23da-44b1-8792-6696d5c4cd12/files/scba-export-M1f0jN/cylinders.json`.
  It contains all 73 cylinder rows plus column, constraint, index, trigger and
  policy metadata, with mode 0600. The count was checked against the returned
  row array. It is not a full database/Storage backup and has not been
  restore-tested. Do not copy its customer data to chat, source control, or
  external systems.
- Current Production deficiency triggers were inspected: no observed trigger
  directly changes SCBA cylinder service status on deficiency creation. A
  read-only aggregate for Cedar Bluff found 23 active members, 4 with the
  required auth-to-department membership link, and 2 of those meeting the
  hydrostatic permission/admin rule. This confirms eligible accounts exist,
  not that the current browser session is one of them.
- Supabase's migration ledger has `version` (required), `statements`, and
  `name` fields. The hydro migration remains absent. Any eventual apply must
  record only this migration consistently; do not blindly push historical
  migrations.
- Isolated end-to-end Storage test passed using disposable PostgreSQL,
  GoTrue, PostgREST and Supabase Storage with synthetic data: permitted
  users in two departments uploaded, registered, downloaded and deleted files;
  users without permission and cross-department callers were denied; direct
  anonymous/authenticated access was denied; and deletion removed metadata
  and objects. This used synthetic authorization fixtures and no Storage
  object policies, not the live schema/policies. Signed URL expiration and
  browser interaction were not tested. Test services were removed.
- The Vercel Production environment lists the Supabase URL, anonymous key and
  service-role key variable names required by the existing attachment routes;
  values were neither read nor changed. Presence does not prove that the values
  are valid or that live Storage access is isolated.
- Final deployment authorization explicitly approved normal linked-CLI login
  role initialization. Read-only catalog checks ran against Production
  `dkyjtocanutceafywdcd`. The referenced department, cylinder, member and
  membership ID/date/active columns have compatible UUID/date/boolean types;
  department and cylinder IDs are primary keys; the only cylinder update
  trigger updates `updated_at`. None of the proposed hydro tables, functions,
  indexes or bucket were found, and the migration version was not recorded.
  The current inventory permission helper calls the app-permission helper,
  which checks active department membership and allows administrators or
  assigned permissions; the inspection/testing key appears in an existing
  assignment. Existing Storage policy expressions and their two helper
  functions restrict access to other named buckets. These checks are partial:
  no real hydro bucket, end-to-end Storage test, Cedar Bluff authorization, or
  successful migration execution has been verified.
- The read-only `supabase backups list --project-ref ... --output json` returned
  `backups: null` and `pitr_enabled: false` for this project. A recoverable
  external database backup and Storage-object recovery have not been verified.
  The user previously required a recoverable Production backup and rollback
  verification before any Production migration. This concrete gate remains
  unmet; do not infer that no external backup exists. No migration, application
  deployment, commit, or push was performed. The authorized CLI query did
  initialize login roles as approved.
- Latest release validation: 75 focused hydro, pump-attachment and reporting
  tests passed; TypeScript and focused new-feature lint passed. The hydro
  migration and synthetic permission/isolation assertions passed in a
  disposable PostgreSQL 17 container. A webpack Production build passed in a
  separate temporary build directory with synthetic Supabase settings; the
  directory was removed. These checks do not prove live Storage isolation or
  current Production schema compatibility.
- Earlier deployment preflight was blocked by the prohibition on another
  login-role initialization; the user has since explicitly approved the normal
  initialization. Actual Storage isolation and a recoverable backup/rollback
  remain unverified. No Production migration, push, commit, deployment or
  Cedar Bluff end-to-end verification was performed.
- CLI role-initialization source review: CLI v2.114.0 constructs linked
  database configuration before executing `db query --linked`; absent an
  existing configured database password, it calls `initLoginRole`, which
  sends `read_only: false` to the experimental Supabase Management API
  `POST /v1/projects/{ref}/cli/login-role`. Supabase documents this endpoint
  as creating a CLI login role with a temporary password, requiring database
  write permission. The CLI puts the returned role and password into its
  in-process connection configuration; no reuse/persistence of those returned
  credentials across invocations was established. Available public client
  code and API docs do not establish whether the backend creates a distinct
  role on every call or reuses/updates a role. Do not equate another call with
  harmless reuse. No endpoint was called during this source review.
- Least disruptive options without another role initialization: an already
  authenticated dashboard session usable by the agent, an already configured
  database credential supplied through the CLI's supported password mechanism,
  or a role-free Management API SQL client that can access the existing CLI
  account credential through an approved Keychain authorization. These are
  possibilities, not verified current access. Do not extract credentials into
  chat or use a new connection/setup without the user's approval.
- Existing-access follow-up: prior successful Production metadata inspections
  used `supabase db query --linked --project-ref dkyjtocanutceafywdcd`.
  Earlier records also observed "Initialising login role"; the installed CLI's
  source shows that initialization calls the create-login-role API, so this
  previously working route conflicts with the user's current prohibition on
  creating another role. The CLI account still lists the target project;
  authentication is not shown to be expired. The database password/URL
  environment variables checked are not set. No credential was extracted
  and no linked SQL command or Production change was attempted in this
  follow-up. A supported existing database connection that avoids role creation
  is still needed for live compatibility checks.
- Latest release request: the user authorized deployment only once verification
  passes and forbade creating another Production login role. The CLI account
  can list the target project, but the prior `supabase db query --linked`
  diagnostic unexpectedly invoked "Initialising login role"; the official
  CLI source shows that initialization calls the create-login-role API.
  The diagnostic returned `SELECT 1`; the role's exact state has not been
  confirmed. Do not run that CLI SQL path again. The operator should review
  the unexpected role and any cleanup separately.
- In the latest release preflight, the official Management API documentation
  was checked for its `read_only` query parameter. An attempt to use the
  existing CLI profile credential for that API timed out at macOS Keychain
  access; no Management API SQL request was sent. Do not bypass the Keychain
  prompt or create a login role. Current function definitions, permissions,
  migration compatibility and effective Storage policy isolation remain
  unverified. No Production migration or deployment was performed.
- The existing shared Supabase page identifies the project as
  `dkyjtocanutceafywdcd` and displays a sign-in URL. The VS Code browser
  integration timed out when attempting to read it; the URL alone is not proof
  of the current authentication state. The user subsequently reported signing
  in and sharing the project page, but another attempt to read the shared page
  timed out. The user confirmed that the URL contains the intended project
  reference; this is user-reported, not independently observed. No
  authenticated Production access was obtained in this preflight.
- The new migration and attachment implementation were inspected locally. The
  user reports that the read-only column query found all four requested
  Production tables and that `scba_cylinders` contains `id`, `department_id`,
  `cylinder_number`, `last_hydrostatic_test_date`,
  `next_hydrostatic_test_due_date`, `status`, and other inventory fields.
  The names needed by the migration are present according to that report;
  column types, nullability and membership columns were not included in the
  report, so full schema compatibility is not established. Constraints,
  triggers, object collisions, permissions, policies, Storage configuration
  and recovery capability remain unverified. Local tests and the November 2
  schema export are not evidence of the current live state.
- The user reports that the read-only bucket metadata query returned no rows
  for `scba-hydro-attachments`. If still absent when applied, the migration
  would create it private (`public = false`), with a 15 MiB object limit and
  PDF, JPEG, PNG, WebP, HEIC and HEIF allowed MIME types. This does not itself
  prove department isolation. The migration creates no `storage.objects`
  policies; existing potentially broad Production policies are still unknown.
  The locally revised attachment metadata policies require active department
  membership and the testing permission. Application routes check the active
  department/session and testing permission before using the server-side admin
  client.
  Uploads use signed upload tokens and downloads use 120-second signed URLs;
  bearer links can be used by anyone holding them until expiry. Verify actual
  cross-department isolation end-to-end before release.
- The user reports that the read-only Production `storage.objects` policies
  have no hydro-specific policy, are scoped to other named buckets and show no
  obvious blanket policy. The policy expressions were not supplied here, so
  that assessment cannot be independently confirmed. No test establishes
  effective access to the proposed bucket, including inherited privileges.
- Local code review and subsequent authorization correction:
  - Upload-token creation, attachment registration and deletion call
    `hydroActor`: it resolves an authenticated active member,
    checks the selected-department session through the user client/RLS, and
    calls `member_has_inventory_permission` for
    `scba_cylinder_inspection_testing` before using the admin client.
  - Attachment GET previously did not check the testing permission. The local
    revision requires the same permission for every attachment route and scopes
    metadata lookup to the session and department before generating a signed
    URL. Session, result, correction and attachment metadata SELECT policies
    now require both active linked membership and testing permission. This is
    an intentional read-access change requested by the user.
  - Session creation/correction uses `save_scba_hydro_session` directly from
    the client. The security-definer RPC requires `auth.uid()` and calls the
    inventory permission helper, then scopes the session and cylinders by
    department. The local revision uses the same membership-and-permission
    helper as reads and rejects false or SQL NULL. Current Production helper
    semantics and permission records remain unverified. Reads use RLS, not
    this RPC.
  - Signed upload tokens and download URLs are generated only after their
    respective route checks, but bearer tokens are usable until expiration
    without a fresh application membership/permission check. No real Storage
    or cross-department end-to-end test has yet verified these paths.
- Local verification of the revised migration on disposable PostgreSQL 17
  passed synthetic SQL assertions covering allowed, missing, NULL and inactive
  permissions, cross-department reads and writes, history, and attachment
  metadata. Nine hydro TypeScript tests passed, including mocked route access
  for attachment operations and cross-department paths; TypeScript and lint of
  the revised TypeScript files passed using matching release-source
  dependencies. These mocks and synthetic SQL do not establish actual Supabase
  Storage or Production isolation.
- Supabase integration discovery did not expose a Supabase MCP SQL tool. The
  existing browser automation timed out; a read-only VS Code accessibility
  inspection showed a Supabase sign-in page rather than an authenticated
  project page. The user says the authorization-function SQL results were
  provided, but their actual rows are not present in the accessible chat or
  dashboard view, so function bodies, effective grants, and permission records
  cannot be independently verified.
- The user reports that **Database > Backups** identifies the project as Free
  and says, "Free Plan does not include project backups"; no scheduled backup
  or backup timestamp is displayed. The user did not start or select a
  restore. This is user-reported, not independently observed. No independently
  recoverable external backup or tested restore has been established; their
  absence is not proven. The recoverable-backup release gate is not met.
- The user reports running the requested read-only schema query. Apart from the
  later CLI diagnostic and its unexpected role initialization noted above, the
  assistant did not make a Production data/schema change, commit, push,
  migration or deployment. No service-role key was used for preflight. Only
  the SCBA worktree was changed; the separate, earlier recovery ledger remains
  untouched.
- The attachment implementation uses a server-side admin client configured
  with `SUPABASE_SERVICE_ROLE_KEY` for Storage and attachment metadata.
  That bypasses Storage RLS; route authorization and signed-URL handling are
  therefore critical. Do not expose a key or use one during this preflight.
  Determine separately whether this existing application dependency is
  acceptable before release; the user's restriction on this preflight is not
  evidence of permission to use a key manually.

## Read-only checks after dashboard sign-in

The user confirmed the project reference and has run the column query in item
1; request its type and membership-column details if needed, rather than
repeating it. In SQL Editor use the remaining `SELECT` statements individually
and do not include customer rows or credentials in shared results. Read-only
catalog access in the dashboard does not prove that the eventual migration
operator has the same privileges.

### Schema and migration prerequisites

1. List the required columns and types:

   ```sql
   select table_name, column_name, data_type, udt_name, is_nullable
   from information_schema.columns
   where table_schema = 'public'
     and table_name in ('departments', 'scba_cylinders', 'members',
                        'auth_user_department_memberships')
   order by table_name, ordinal_position;
   ```

   Confirm UUID department/cylinder/member/auth IDs and membership joins;
   `members.active` is boolean; cylinder last and next hydro dates are dates;
   and `departments.id` and `scba_cylinders.id` can be referenced. Inspect
   existing constraints, indexes, triggers and policies for compatibility and
   verify no existing cylinder trigger changes status or blocks date updates.

   ```sql
   select c.relname, pg_get_constraintdef(k.oid) as definition
   from pg_constraint k join pg_class c on c.oid = k.conrelid
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname in ('departments', 'scba_cylinders', 'members',
                       'auth_user_department_memberships')
   order by c.relname, k.conname;

   select schemaname, tablename, indexname, indexdef from pg_indexes
   where schemaname = 'public' and tablename = 'scba_cylinders'
   order by indexname;

   select c.relname, t.tgname, pg_get_triggerdef(t.oid) as definition,
          pg_get_functiondef(t.tgfoid) as trigger_function
   from pg_trigger t join pg_class c on c.oid = t.tgrelid
   join pg_namespace n on n.oid = c.relnamespace
   where not t.tgisinternal and n.nspname = 'public'
     and c.relname = 'scba_cylinders' order by t.tgname;
   ```

2. Inspect all overloads, owners, definer status, grants and actual bodies of
   the authorization helpers and their dependencies. Confirm active-member and
   selected-department behavior, `inventory_management` fallback if present,
   the permission key `scba_cylinder_inspection_testing`, and effective
   authorization for both writes and reads. Inspect dependent helper bodies
   shown by these definitions as well.

   ```sql
   select p.oid::regprocedure as signature, pg_get_userbyid(p.proowner) as owner,
          p.prosecdef, p.proconfig, p.proacl, pg_get_functiondef(p.oid) as definition
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where (n.nspname = 'public' and p.proname in
          ('member_has_inventory_permission', 'member_has_app_permission',
           'scba_hydro_can_read', 'save_scba_hydro_session'))
      or (n.nspname = 'auth' and p.proname = 'uid')
   order by 1;
   ```

3. Check all intended object names for collisions and inspect effective roles,
   grants, owners and RLS on the pre-existing referenced tables. An existing
   hydro object or incompatible index needs explicit review, not overwrite.

   ```sql
   select name, to_regclass('public.' || name) as existing_object
   from unnest(array['scba_cylinders_id_department_hydro_idx',
     'scba_hydro_sessions', 'scba_hydro_results', 'scba_hydro_baselines',
     'scba_hydro_corrections', 'scba_hydro_corrections_id_seq',
     'scba_hydro_attachments', 'scba_hydro_results_cylinder_idx']) as names(name);

   select n.nspname, c.relname, pg_get_userbyid(c.relowner) as owner,
          c.relrowsecurity, c.relforcerowsecurity, c.relacl
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where (n.nspname = 'public' and c.relname in
     ('departments', 'scba_cylinders', 'members', 'auth_user_department_memberships'))
      or (n.nspname = 'storage' and c.relname in ('buckets', 'objects'))
   order by n.nspname, c.relname;

   select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
   from pg_policies
   where (schemaname = 'public' and tablename in
     ('departments', 'scba_cylinders', 'members', 'auth_user_department_memberships'))
      or (schemaname = 'storage' and tablename = 'objects')
   order by schemaname, tablename, policyname;
   ```

   Establish the actual migration execution identity and its effective
   privileges: `CREATE` in `public`, ownership or required permissions for
   existing tables/index creation and foreign-key references, bucket insertion,
   function creation, and permission to grant/revoke to the intended roles.
   Also verify RLS/function-owner behavior for the security-definer functions
   and that intended application roles can execute/read only what is required.
   Do not assume dashboard SQL Editor permissions equal deployment permissions.

### Attachment storage and isolation

4. Inspect the proposed bucket, if it already exists:

   ```sql
   select id, name, public, file_size_limit, allowed_mime_types
   from storage.buckets where id = 'scba-hydro-attachments';
   ```

   The migration creates a private bucket with a 15 MiB limit and PDF, JPEG,
   PNG, WebP, HEIC and HEIF types; `ON CONFLICT DO NOTHING` only rejects a
   pre-existing *public* bucket, so a pre-existing bucket's actual size and
   MIME restrictions must be checked separately. Review every existing
   `storage.objects` policy above, including broad permissive policies that
   match this new bucket. There are no new `storage.objects` policies in this
   migration.

5. Before deployment, verify real end-to-end behavior in an isolated
   non-Production Supabase environment: two departments, active/inactive
   members, an authorized tester and a member without testing permission.
   Check session/result/attachment metadata, upload, read, download, delete,
   cross-department IDs and paths, direct Storage access, public URLs and
   signed-URL expiry. Confirm user routes authorize before invoking their
   server-side admin client. Existing mock and synthetic tests do not establish
   actual Storage isolation. Do not upload test files to Production during
   this preflight.

### Backup and rollback

6. In the verified project's **Database > Backups** dashboard, inspect the
   latest successful recoverable backup, timestamp, retention, and available
   restore destination/options; inspect **Point in Time** if available.
   Record what the project actually offers, who can restore it, and evidence
   that a restore can succeed. Do not start a backup, restore, or settings
   change in this preflight. Confirm a tested recovery route and acceptable
   recovery point/downtime with the operator; a visible backup alone does not
   prove recoverability.
7. Inventory a separate recoverable copy of Storage object bytes and a way to
   reconcile them with database metadata. Supabase documents that database
   backups include Storage metadata, not Storage objects. A database restore
   can discard unrelated customer writes made after its recovery point.
8. Prepare and rehearse a release-specific rollback: stop hydro writes under
   a proven operator-controlled process, preserve/export any new hydro
   sessions, results, audit records, cylinder date changes and attachment
   objects, roll the app back to its prior compatible deployment, and
   reconcile any affected data before considering schema reversal. Do not
   drop tables, delete objects, or restore a whole database without separately
   approved, tested steps; prior app rollback alone does not undo the migration
   or repair data. If a data-preserving procedure cannot be demonstrated, do
   not deploy.

References: Supabase [Database Backups](https://supabase.com/docs/guides/platform/backups)
and [Storage Access Control](https://supabase.com/docs/guides/storage/security/access-control).
These describe platform capabilities, not verified project settings.

## Exact next action

No-go until authenticated read-only access without role initialization is
available, a recoverable database and Storage backup plus tested rollback are
established, and the revised feature passes isolated real Supabase Storage and
cross-department end-to-end testing. Review the unexpected CLI role with the
operator; obtain access through an authorized existing credential path without
bypassing Keychain. Then verify remaining schema/permission prerequisites and
Cedar Bluff authorization before release. Do not create another login role,
expose credentials, or change Production before these gates pass.


## EMS deferred release — production release (2026-11-29)

- PR #49, `Repair EMS certification cycle accounting and manual credit protection`, was merged to `main` as `09fc6dcfb09b98757b4ce9eccdffccbc338fda2d`. Production migrations `repair_ems_preview_cycle_accounting` and `secure_ems_credit_recalculation_requester` applied successfully.
- Production audit after release: 56 EMS requirement sets, six member cycle rows initialized, and six profiles with eligible cycle dates. This does not mean every department's certification tracker is fully configured.
- Cedar Bluff Fire & Rescue (Production demo) had eight EMS certification profiles: one missing an expiration date and four expired. Elliott had two profiles, both missing expiration dates. Red Oak had no EMS tracker profiles at the time of the audit. Missing dates were not invented or backfilled.
- The report snapshot table was created as service-role-only. Authenticated Production report loading and snapshot persistence still need an end-to-end verification; do not claim snapshot-driven reporting is confirmed until that is tested.
- The Production Cedar Bluff demo contains 130 EMS supply items explicitly labeled `TEST -` and annotated as copied from Maple Ridge Preview, not verified actual stock. They were left untouched during the audit because their intended retention/cleanup was not established. Do not treat these as verified department inventory.
- The application release is live; the latest Production deployment as of the audit is `dpl_BqWbwcyefBv765aPcbfexryPJ5Ek` (READY, commit `6de03b88cd264f395803b0e729757ee1728336e5`).

## Production audit — security and performance (2026-11-29)

- PR #50, `Tighten anonymous access to internal security-definer functions`, merged as `23051b0b900d6029517a0d4ee5a73db2af8b44ac`. Migration `tighten_anon_security_definer_execute` was applied to Maple Ridge Preview and Production.
- The migration revoked inherited PUBLIC/direct anon EXECUTE from public SECURITY DEFINER functions outside the public department-registration flow, while preserving the prior effective authenticated and service-role access. The two intentionally public RPCs remain `register_department_member_account` and `validate_department_registration_candidate`. Post-migration verification found exactly those two anonymous SECURITY DEFINER functions; authenticated access to the newer create/update member RPC overloads remained enabled.
- A read-only `SET ROLE anon` check returned zero rows for departments, members, training events and EMS supplies. The only checked public reference lookup exposed three generic deficiency-status rows. This check is not a substitute for a complete authenticated cross-department test.
- PR #51, `Remove exact duplicate database indexes`, merged as `6de03b88cd264f395803b0e729757ee1728336e5`. Migration `remove_exact_duplicate_indexes` was applied to Preview and Production. Removed three exact duplicate indexes, retaining the equivalent indexes with active usage. No table rows or constraints were changed. Post-migration catalog check confirmed the duplicate definitions are gone.
- Production RLS is enabled on the public tables inspected. Ten tables have RLS enabled but no policies; most are internal/service-role-only (EMS snapshots, email queues, expiration alerts, certification guard table and SCBA hydro baselines). The legacy `inspection_results` table also has no policies and is not used by the current SCBA app paths, which use `scba_inspection_results`. Do not add policies without a demonstrated application need.
- Supabase security advisor still reports 80 mutable-search-path functions, but a direct catalog check found no SECURITY DEFINER function lacking a fixed search_path. The warning set should be reviewed as a performance/maintainability cleanup, not bulk-altered.
- Remaining Supabase performance advisor findings after duplicate-index cleanup: 246 unindexed foreign keys, 291 auth/RLS init-plan warnings, 180 multiple-permissive-policy warnings, and 131 unused-index warnings. Current department tables are small; do not blindly add 246 indexes or rewrite policies. Prioritize only after query-path/row-volume evidence and regression tests.
- Leaked-password protection is disabled in Supabase Auth. This is a security improvement candidate; no Auth configuration was changed because the available project tooling did not expose a verified configuration update path in this audit.
- Runtime verification after the latest Production deployment found no Vercel error logs for that deployment in the checked 30-minute window. Supabase notification worker calls for EMS expiration scanning, certification email scanning and queue claiming returned HTTP 200 at 2026-11-29 04:00 UTC.
- Remaining runtime/config notes: `WEATHERAPI_KEY` is missing, so the weather panel falls back to “Unavailable”; this does not block core workflows. A single EMS CE progress `Invalid API key` error was recorded on an older deployment, not the current deployment. Recheck the EMS CE report in an authenticated Production session before closing that item.
- Representative authenticated RLS simulation was also run for one active linked account in each Production department (Cedar Bluff, Elliott Fire Department, Elliott Volunteer Fire and Rescue Association, and Red Oak). Each account saw exactly one department row and only its permitted member/training/EMS-supply rows; no cross-department rows were visible in the tested core tables. This is a four-account representative check, not a complete role matrix or proof for every table/permission combination.
- Cross-department relationship audit found zero mismatches across 12 core links: training attendance to event/member, assigned training to assignment/member, EMS batches to supply items, EMS CE profiles and credit sources to members, apparatus inspections to apparatus/member, pediatric bag sessions to bags, drug-box inspections to boxes, and member certifications to members.
- Report-suite review confirmed the 13 historical drug-box/pediatric-bag report test failures are not currently supported report workflows: the current report registry/runner does not register or implement those report types, and `package.json` has no report-test script. The tests are orphaned expectations, not proof of a live report malfunction. No new reports were added because that would introduce a new product workflow rather than repair an established one.
- The audit did not delete or modify the Cedar Bluff test supply records, invent certification dates, change department settings, or alter any existing product workflow.


## Follow-up audit — inventory permission enforcement (2026-11-29)

- A Production RLS simulation exposed a real authorization bypass in the inventory special-permission rollout. An active Firefighter account with `special_permissions_enabled = false`, no `inventory_management` app permission, and no `fire_extinguisher_management` permission was still able to update a department fire-extinguisher row through the legacy `fire_extinguishers_update_by_department_member` policy. The update was a no-op inside a transaction and was rolled back; no Production inventory data changed.
- Root cause: `20260910130000_master_special_permissions_catalog_and_inventory_rls.sql` defines `replace_inventory_write_policy` with `pg_policies.cmd = lower(p_command)`. PostgreSQL reports policy commands as uppercase (`INSERT`, `UPDATE`, `DELETE`), so the helper did not find/drop existing write policies. The newer special-permission policy was added alongside the older permissive policy; PostgreSQL ORs permissive policies, allowing the legacy policy to bypass the new check.
- A corrective migration was created on branch `fix/inventory-special-permission-policy-replacement` as `20261129211500_repair_inventory_special_permission_policy_replacement.sql`. It compares `upper(cmd) = upper(p_command)` and reapplies the intended policy replacement across the same three table groups in the original migration. Applied to Production on 2026-11-29 after Preview validation. Post-migration Production catalog verification confirms 99 expected special-permission write policies and zero legacy department-member INSERT/UPDATE/DELETE policies in the inventory catalog.
- The corrective migration was applied to Maple Ridge Preview and verified to remove the older write-policy families from the targeted tables. Three policy names remain in the count because PostgreSQL truncates long names at the identifier limit; those remaining entries are the newly created special-permission policies, not legacy policies. Preview test data has no linked Firefighter auth account, so a live authenticated Firefighter denial test remains pending.
- This issue affects inventory assets, testing/inspection records and equipment-assignment tables covered by the original special-permission catalog. Do not treat it as a data-integrity problem; it is an authorization-policy defect. No inventory rows were changed.
- The separate EMS container replacement `postponed` status migration was also applied to Maple Ridge Preview and verified in the status check constraint. Production already supports `outstanding`, `postponed`, and `replaced`; no Production change was made for this item.

## Follow-up audit — PIE equipment assignment schema drift (2026-11-29)

- Production's `pie_equipment_assignments` check constraints accept `Member`, `Apparatus`, `Station`, and `Unassigned`, but reject `Equipment` and do not validate `equipment_reference` for an Equipment assignment. Maple Ridge Preview accepts `Apparatus`, `Station`, `Equipment`, and `Unassigned`, with the expected required `equipment_reference` check.
- The current Production PIE form explicitly offers `Equipment` and writes `equipment_reference`; it does not offer `Member`. Therefore selecting Equipment in Production will be rejected by the database constraint, despite the UI presenting the option. Current Production data has 5 Apparatus and 11 Unassigned PIE assignments; no existing Member/Equipment assignments were found.
- A corrective migration was created on branch `fix/pie-equipment-assignment-production-constraint` as `20261129212000_restore_pie_equipment_assignment_constraints.sql`. It restores the same supported assignment types and field requirements as Maple Ridge Preview. Applied to Production on 2026-11-29 after a transaction-scoped regression test successfully inserted an Equipment assignment with a nonblank equipment_reference and rolled the test back. Post-migration catalog verification confirms the expected constraints.
- This is a schema compatibility defect, separate from the inventory special-permission RLS defect. No Production data was changed.

## Follow-up audit — deficiency/maintenance file visibility (2026-11-29)

- Production Storage bucket `deficiency-photos` is configured as **public**. Public buckets allow retrieval by object URL without the authenticated `storage.objects` SELECT policy; that policy does not make objects private.
- The same bucket stores both ordinary deficiency photos and maintenance-record photos/attachments. Maintenance uploads are performed with the service-role client under `{department_id}/maintenance/{record_id}/...`; maintenance UI code resolves those paths with `getPublicUrl`. The Storage write/delete policies explicitly exclude the `maintenance` path for authenticated users, but public-bucket reads bypass SELECT RLS.
- At audit time, Production had four objects in this bucket: two maintenance-path objects and two root-level brand-mark images. No evidence of real incident or patient images was found in this small sample, but future uploaded deficiency or maintenance files would be publicly retrievable by anyone who obtains their URL.
- This is an access-model decision requiring a coordinated change (private bucket plus signed-URL generation and display across desktop/mobile/report paths) rather than a safe bucket-flag flip. No Storage settings or objects were changed. Track as a security/privacy hardening item before departments begin storing sensitive imagery.

## Follow-up audit — EMS report snapshot and manual-credit verification (2026-11-29)

- Production `ems_report_snapshots` contains 23 rows, all for one snapshot date (`2026-11-29`) and one department. Repository search finds a writer/upsert in `lib/ems/department-ems-progress-data.ts` and the table migration, but no application read path for `ems_report_snapshots`. The current department report is built from live source rows and then snapshots are written; saved snapshots are not yet demonstrated as the source for historical report reproduction. Treat this as an audit-history limitation, not proof that historical report reconstruction works.
- The Production snapshot table remains RLS-enabled with no client policies (service-role-only by design); do not add client policies simply to make the rows visible.
- Manual-credit protection was rechecked from the Production RPC definition and a transaction-rolled-back Preview simulation: the recalculation RPC preserves a source row when it has a manual override, deletes/replaces only non-manual allocations, and avoids recreating an auto allocation for the same source/requirement/cycle when a manual override already exists. The Preview test inserted a synthetic manual override, ran empty auto-recalculation inputs, verified the source remained, and rolled the transaction back. No Production credits or allocations were changed.

- A transaction-scoped Production regression check then temporarily replaced only the fire-extinguisher write policies with the intended special-permission policies. The same Firefighter update returned zero rows (denied); the transaction was rolled back, leaving Production unchanged. This demonstrates that removing the legacy policy closes the reproduced bypass.
- Policy-catalog comparison found 99 expected special-permission write policies across the 33 catalog tables present in each environment. Maple Ridge Preview has all 99 after the correction. Production currently has 93; the six missing entries are INSERT/UPDATE policies for the three gas-monitor calibration tables. The corrective migration recreates these along with the rest of the catalog.

- A Production transaction-scoped regression check applied the proposed PIE constraints temporarily and successfully inserted an `Equipment` assignment with a nonblank `equipment_reference`; the transaction was rolled back. An initial attempt used a PIE item that already had an open assignment and was rejected by the existing one-open-assignment unique index before reaching the check; the retry used an unassigned item and passed.

## Follow-up audit — EMS tracker permission parity (2026-11-29)

- The Production EMS track-profile write policy permits either `ems_certification_tracking_management` or `ems_management`. Maple Ridge Preview had drifted back to `ems_management` only, despite the dedicated permission being present and active in its permission catalog. This would make Preview reject users granted only the dedicated EMS certification-tracking permission.
- Restored the exact Production policy on Maple Ridge Preview using the dedicated permission OR broad EMS-management permission. Re-read both catalogs and confirmed the `USING` and `WITH CHECK` predicates now match exactly. No Production change or member-data change was made.

## Follow-up audit — Maple Ridge Preview deployment configuration (2026-11-29)

- The `redline-hq-preview` Vercel project has branch-scoped `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` values for the `preview` branch and selected named feature branches, but not for `main`. Its `SUPABASE_SERVICE_ROLE_KEY` is scoped to `preview` only.
- The failed Preview-project deployment from `main` is therefore an environment-configuration failure during build-time Supabase client initialization, not evidence of a TypeScript or application compilation defect. The `preview` branch has its own environment values and is the configured Maple Ridge Preview branch. No Vercel environment variables were changed during this audit.

- A fresh full-catalog Production check counted 155 public base tables; RLS is enabled on all 155 (zero public tables with RLS disabled). This confirms table-level RLS is consistently enabled, but it does not mean every policy is correct—the inventory permissive-policy bypass documented above was found despite RLS being enabled.

- A fresh Production catalog check found 120 public SECURITY DEFINER functions and zero without a fixed `search_path`. Exactly two remain directly executable by `anon`: `validate_department_registration_candidate(text,text)` and `register_department_member_account(text,text,text)`, both with fixed search paths and retained as the intentional public registration flow. No additional anonymous SECURITY DEFINER execution grant was found.

- Vercel confirmed the same build-time Supabase-client error on the new `fix/inventory-special-permission-policy-replacement` PR deployment: compilation and TypeScript pass, but page-data collection for `/apparatus/[id]/daily-check` fails because the branch has no branch-scoped Preview Supabase URL/anon-key values. This is configuration-only; no application code change was made to work around missing credentials.


## Production audit continuation — 2026-11-29

- PR #52 corrective inventory permission migration was applied to Production. Verification confirms all 99 expected special-permission INSERT/UPDATE/DELETE policies are present across the catalog and the legacy department-member write-policy bypasses are gone from those inventory tables. No inventory records were changed.
- PR #53 PIE assignment constraint correction was applied to Production. The supported values are Apparatus, Station, Equipment, and Unassigned; Equipment requires a nonblank equipment_reference. No existing assignment rows were modified.
- PR #54 validated both pre-existing gas-monitor assignment CHECK constraints in Preview and Production. Production data satisfied both checks; there are now zero unvalidated constraints in the public schema. No rows were changed.
- Production deployment for PR #54 commit d7b17f1 completed successfully (READY). PR #55 contains a narrow PDF extraction fix: PDF.js is now imported only when the fallback parser is needed, avoiding a module-startup DOMMatrix crash before the primary pdf-parse path. The PR is awaiting its Preview build before merge.
- Security baseline rechecked: all 155 public base tables have RLS enabled (zero disabled). Ten tables intentionally have no client policies; nine are internal/service-role-only, and legacy inspection_results is unused by the current app and remains blocked by RLS. No policy was added to service-role-only tables.
- No public SECURITY DEFINER function lacks a fixed search_path. The two anonymous SECURITY DEFINER RPCs remain the intentional department registration flow. The 92 authenticated SECURITY DEFINER advisor warnings and 80 mutable-search-path warnings were not bulk-modified: the latter are non-SECURITY-DEFINER functions, and the reviewed helper/RPC patterns use requester or department permission checks. Continue auditing function call paths rather than revoking grants blindly.
- Production Storage bucket deficiency-photos is still public. It contains only four observed objects at audit time, including Redline brand-mark files and a maintenance README, but public-bucket reads bypass the authenticated Storage SELECT policy. Do not flip it to private until signed-URL retrieval and department-scoped reads are implemented across desktop/mobile Deficiency and Maintenance screens; otherwise existing photo/attachment workflows will break. Treat as an outstanding security/privacy hardening item.
- Supabase Auth leaked-password protection remains disabled. Available project tools do not expose a verified Auth configuration update path, so it was not changed.
- Runtime error review (7 days): WEATHERAPI_KEY is missing (weather falls back to Unavailable; non-blocking); PDF extraction recorded 38 DOMMatrix startup failures on Nov 24 (PR #55 addresses the import timing); certification-email scan timeouts occurred twice Nov 23–26; one EMS-supply withdrawal queue claim timed out Nov 27; one EMS CE progress Invalid API key error occurred on an older deployment Nov 29 02:07 UTC. No current Vercel Security Review vulnerabilities were open. Recheck email queues and EMS CE report after the current production deployment.
- Performance advisor still reports 246 unindexed foreign keys, 291 RLS init-plan warnings, 180 multiple-permissive-policy warnings, and 128 unused-index warnings. Do not bulk-add indexes or rewrite policies; prioritize with actual query and role-path evidence.


---

## Production audit — 2026-11-29 final pass

**Scope:** production Supabase project `dkyjtocanutceafywdcd`, production Vercel project `redline-hq`, and the current `main` application code. Red Oak production records were not used as test data. No Maple Ridge preview work was performed during this audit pass.

### Completed production security work

- Department-scoped member access is enforced by the selected department context. Member create/update/role RPCs require an active member in the requested department; ambiguous legacy overloads are revoked.
- Deficiency access helpers resolve permissions from the actual row's department. Member app permissions and notifications are department-scoped.
- Deficiency photos, department documents, and training evidence use private storage policies scoped to active department membership and the correct object path. Private upload size limits are enforced.
- Anonymous direct writes to public application tables are revoked. Effective anonymous SELECT/INSERT/UPDATE/DELETE privileges across public tables are all zero.
- Legacy inspection-results client grants and unused/trigger-only SECURITY DEFINER RPC grants are revoked.
- Public registration preflight remains callable by `anon` because unauthenticated registration requires it. It does not return an Auth user UUID. The legacy account-creation RPC is not executable by anon or authenticated clients.
- SECURITY DEFINER functions have fixed search paths. Trigger/event-trigger functions are not directly executable by anon/authenticated clients.
- Auth policy lookups were wrapped/cached to eliminate the advisor's auth RLS init-plan warnings.
- Admin Supabase client is server-only and checks required environment configuration.
- PDF extraction endpoints enforce active membership and document-management permission before processing.

### Production database verification

- **155 public tables; 0 with RLS disabled.**
- **0 effective anonymous table privileges** for SELECT, INSERT, UPDATE, or DELETE.
- **11 RLS-enabled tables with no policies** are intentionally backend/service-only; 0 have anon/authenticated table grants. This includes the legacy `daily_checks` table, which is empty and not used by the live dashboard.
- **5 storage buckets; 0 public buckets.**
- **0 public functions missing a fixed search path.**
- **0 trigger/event-trigger functions directly executable by anon/authenticated.**
- **63 authenticated-executable SECURITY DEFINER functions** were reviewed for Auth/department permission guards; do not revoke these indiscriminately.
- **1 anon-executable SECURITY DEFINER function** remains: `validate_department_registration_candidate`, the intended registration preflight. It does not disclose `auth_user_id`.
- Cedar Bluff authenticated-context tests confirmed no visibility into Red Oak members, apparatus, member app permissions, or notifications. Cross-department registration-code rotation was denied. Cross-department storage access was denied. Member create/update/role tests used rollback transactions; no test records were persisted.

### Application and deployment verification

- TypeScript check: pass.
- ESLint on changed files: pass.
- Supported automated test suite: **876 passed, 0 failed, 5 skipped**.
- Two legacy report test files for drug boxes and pediatric bags remain excluded from `test:all` because those report types are not implemented. The 5 skipped tests are existing skips.
- `npm audit`: **0 vulnerabilities** after compatible lockfile updates; no forced major-version upgrades.
- Latest production Vercel deployment is READY and aliases `redlinefirehq.com` and `redline-hq.vercel.app`. No production error/fatal runtime logs were returned for the last 24 hours.
- The Iowa CCP credit code is now recognized separately from the generic EMS topic selector, restoring the 46-hour Iowa CCP total; the NREMT Paramedic 30-hour national component remains separate.
- Qualification readiness now keeps expiring role-required certifications visible as missing when the role has qualification requirements, while certification-only roles remain scored in Certifications & Currency.
- Ground-ladder inspection stamps use America/Chicago rather than the Vercel server's UTC timezone.

### Remaining items and limitations

1. **Manual Supabase Auth setting:** leaked-password protection is still disabled. The project is on the Pro plan, so it is available. Enable **Prevent the use of leaked passwords** under Authentication → Auth settings → Password security: https://supabase.com/dashboard/project/dkyjtocanutceafywdcd/auth/providers?provider=Email
2. Supabase performance advisor still reports 246 unindexed foreign keys, 127 unused indexes, 66 overlapping permissive-policy warnings across anon, authenticated, and platform roles, and one Auth connection-allocation note. These were not bulk-changed: indexes and policy overlap need workload-aware review. The anon policy warnings do not create anonymous table access because anon has zero effective public-table privileges; authenticated overlaps include the expected department-read plus permission-checked admin/write policy combinations and still merit case-by-case review.
3. The full repository still has legacy ESLint debt outside changed files. CI now typechecks the full project and lints changed files; the modified files pass.
4. This pass included database permission/transaction tests, automated tests, deployment verification, and production runtime-log review, but not a browser-driven click-through of every module. Red Oak was deliberately not used as a test bed.

**Status:** production database access boundaries, storage privacy, application changes, dependency audit, and production deployment checks are complete. The leaked-password-protection dashboard toggle is the one remaining security action before calling the Supabase security advisor fully clean.
