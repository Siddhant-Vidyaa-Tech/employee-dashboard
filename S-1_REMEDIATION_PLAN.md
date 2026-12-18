VIDYAA TECH — PHASE J / M3-R: S-1 CREDENTIAL REMEDIATION PLAN
Prepared by: VT - Systems (systems-architect), acting as CTO coordinator
Scope: S-1 CRITICAL — MongoDB Atlas credentials exposure via `.env`
Constraint: Read-only planning only. NO credential rotation. NO git history rewriting. NO commits/pushes/deploys.
Repo: C:/Users/admin/Documents/Employee Dashboard, branch ems-cloudflare-deployment

================================================================================
1. CURRENT STATE VERIFICATION (OBSERVED)
================================================================================

1.1 `.env` file existence
- File exists: C:/Users/admin/Documents/Employee Dashboard/.env (199 bytes, dated Jun 19 18:20)
- Contains: MONGODB_URI and DATABASE_URL with embedded MongoDB Atlas credentials
  (cluster0.qqpe50g.mongodb.net)
- Contents NOT read by VT-Systems (secret protection honored)

1.2 Git tracking status (VT-Systems direct verification)
- `git ls-files .env` → EMPTY (`.env` is NOT currently tracked)
- `git check-ignore .env` → `.env` (`.env` IS in `.gitignore`, line 8)
- `git log -- .env` → EMPTY (no git commits touched `.env`)
- `git status --short .env` → EMPTY (no status; file is ignored)

1.3 Discrepancy with VT-QA finding
- VT-QA reported: `git ls-files .env` returns `.env` (tracked-but-ignored case)
- VT-Systems direct verification: `git ls-files .env` returns EMPTY (not tracked)
- Resolution needed: Re-verify git tracking status before any remediation action.
  If `.env` is confirmed untracked, S-1 severity may reduce from CRITICAL to HIGH
  (local file exposure only, no git history exposure). If `.env` is confirmed
  tracked, S-1 remains CRITICAL (git history exposure).

1.4 `.gitignore`
- Line 8: `.env` (already ignored)
- Also ignores: `.env.staging`, `node_modules/`, `dist/`, `*.log`, OS files

1.5 `.env.example`
- Does NOT exist (confirmed: `ls -la .env.example` → No such file)

1.6 Other env-like tracked files
- `.env.development` IS tracked (contains `VITE_ENABLE_DEV_ROLE_PREVIEW=false`)
  — no secrets, no action needed

================================================================================
2. S-1 REMEDIATION PLAN
================================================================================

Phase 1 — Verification (read-only, no approval needed)
  Step 1.1: Re-verify `.env` git tracking status (`git ls-files .env`, `git log -- .env`)
  Step 1.2: Confirm `.env` remains in `.gitignore`
  Step 1.3: Confirm no other tracked files contain secrets (scan tracked files for
            URI patterns, passwords, keys — read-only grep)

Phase 2 — Repository remediation (requires Director approval if git operations)
  Step 2.1: If `.env` is tracked → `git rm --cached .env` (stops tracking, keeps local file)
  Step 2.2: If `.env` is NOT tracked → no git untracking needed; ensure `.gitignore` entry remains
  Step 2.3: Create `.env.example` with placeholder values (no real credentials)
  Step 2.4: Verify `.env` is not accidentally re-tracked in future commits

Phase 3 — Credential rotation (requires explicit Director approval)
  Step 3.1: Rotate MongoDB Atlas cluster credentials (cluster0.qqpe50g.mongodb.net)
  Step 3.2: Update local `.env` with new credentials
  Step 3.3: Verify application connects with rotated credentials

Phase 4 — Historical exposure assessment (requires Director approval for history rewrite)
  Step 4.1: If `.env` was ever committed → audit git history for credential exposure
  Step 4.2: If exposure confirmed → evaluate `git filter-repo` / BFG history rewrite
  Step 4.3: If history rewrite needed → Director approval required BEFORE execution

Phase 5 — Verification & acceptance (read-only)
  Step 5.1: `git ls-files .env` → EMPTY (not tracked)
  Step 5.2: `.env.example` exists with placeholder values only
  Step 5.3: No real credentials in any tracked file
  Step 5.4: `.env` remains in `.gitignore`
  Step 5.5: VT-QA independently verifies all acceptance criteria

================================================================================
3. OPERATIONS REQUIRING DIRECTOR APPROVAL
================================================================================

The following operations MUST NOT be executed without explicit Director approval:

APPROVAL-A: Credential rotation
  - Rotate MongoDB Atlas cluster credentials (cluster0.qqpe50g.mongodb.net)
  - Reason: Changes production database access credentials; affects all environments

APPROVAL-B: Git history rewriting (if `.env` was ever committed)
  - `git filter-repo`, BFG Repo-Cleaner, or equivalent history rewrite
  - Reason: Destructive git operation; rewrites commit history; affects all collaborators

APPROVAL-C: `git rm --cached .env` (if `.env` is found to be tracked)
  - Stops git tracking of `.env` while preserving local file
  - Reason: Modifies git index; changes repository state

APPROVAL-D: Any commit, push, or deploy related to S-1 remediation
  - Reason: All deployment and version-control changes require authorization

================================================================================
4. OPERATIONS THAT CAN PROCEED WITHOUT DIRECTOR APPROVAL (READ-ONLY)
================================================================================

- Re-verifying `.env` git tracking status (`git ls-files`, `git log`, `git check-ignore`)
- Scanning tracked files for secret patterns (read-only grep, no output of secrets)
- Drafting `.env.example` content with placeholder values (not committing)
- Documenting the remediation plan and acceptance criteria
- Coordinating with VT-QA for independent verification

================================================================================
5. ACCEPTANCE CRITERIA (OBJECTIVE, VERIFIABLE)
================================================================================

AC-1: `git ls-files .env` returns EMPTY (`.env` not tracked by git)
AC-2: `.env` remains listed in `.gitignore`
AC-3: `.env.example` exists with placeholder values only (no real credentials)
AC-4: No tracked file contains real MongoDB Atlas credentials or other secrets
AC-5: `.env` local file exists but is untracked and ignored
AC-6: VT-QA independently confirms AC-1 through AC-5

================================================================================
6. RISK ASSESSMENT IF REMEDIATION DELAYED
================================================================================

- If `.env` is untracked (current observation): Risk is limited to local file
  exposure. Any developer with filesystem access can read credentials. No git
  history exposure.
- If `.env` is tracked (VT-QA's finding): Risk includes git history exposure.
  Any actor with repo read access (including forked/cloned copies) can obtain
  credentials from git history. MongoDB Atlas cluster is exposed.

================================================================================
7. NEXT STEPS
================================================================================

1. VT-Systems re-verifies `.env` git tracking status (read-only)
2. This plan is submitted to VT-Chief / Director for review
3. Director approval obtained for APPROVAL-A through APPROVAL-D as applicable
4. VT-QA independently verifies all acceptance criteria after remediation
5. S-1 classified as RESOLVED only after all acceptance criteria met

================================================================================
STATUS: NOT STARTED (planning phase only — no remediation executed yet)
================================================================================