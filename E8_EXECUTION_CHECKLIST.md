# PHASE E — FINAL E8 EXECUTION CHECKLIST (PRE-EXECUTION)

**Prepared by:** VT-QA (@qa-and-security-engineer)
**Audience:** VT-DATABASE (@database-engineer), VT-CTO (@vidyaa-tech--cto)
**Repository:** C:/Users/admin/Documents/Employee Dashboard
**Branch:** ems-cloudflare-deployment
**Commit:** cc71a0c
**Working directory:** `C:/Users/admin/Documents/Employee Dashboard/server`

---

## STATUS — NOT YET EXECUTED

**Constraint:** Do NOT execute the live integration suite until VT-DATABASE confirms provisioning of the `stage3a-writer` account on `ems_stage3a_test`.

**Current state:**
- MongoDB is confirmed running: `mongod` PID 14236, listening on `127.0.0.1:27017`, replica set rs0 PRIMARY.
- VT-DATABASE is provisioning the scoped `stage3a-writer` user on `ems_stage3a_test`.
- E8 test files are currently blocked (2 fail with "Database integration requires an authenticated test-only account").

---

## 1. EXACT TEST COMMANDS TO BE RUN

Run from `C:/Users/admin/Documents/Employee Dashboard/server/`:

### E8 Integration Tests (trigger immediately once VT-DATABASE confirms provisioning)
```bash
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/models/user-reference-index.integration.test.js tests/integration/production-integration.test.js
```

### Full Suite Regression (after E8 passes)
```bash
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/**/*.test.js
```

---

## 2. COMPLETE ENVIRONMENT VARIABLE LIST

| Variable | Required Value | Description |
|---|---|---|
| `STAGE3A_RUN_LOCAL_DB_TESTS` | `true` | Explicit opt-in gate that enables the 6 E8 integration tests (4 production-integration + 2 user-reference-index). Without it, tests skip with message "requires explicit local disposable replica-set opt-in". |
| `STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED` | `true` | Confirmed by VT-QA/VT-DATABASE that a test-only account exists. Validated by `validateIntegrationTestMode()` in `migrations/001_foundation_dry_run.js`. Throws if not "true". |
| `TEST_MONGODB_URI` | `mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test` | Must point exclusively to `ems_stage3a_test` on `localhost`/`127.0.0.1`. Explicitly rejects `ems` production database and any non-local host. |

> **Note:** `MONGODB_URI` environment variable is NOT used by the test suite. Do not set it.

---

## 3. EXPECTED TEST COUNTS PER FILE (ONCE UNLOCKED)

### File A: `tests/models/user-reference-index.integration.test.js`
| Test Name | Expected Result |
|---|---|
| Employee.userId partial unique index permits missing/null and rejects duplicate ObjectIds | PASS |
| employees.email_1 unique behavior is compatible in the disposable test database | PASS |
| **Totals** | **2 pass, 0 fail, 0 skip** |

### File B: `tests/integration/production-integration.test.js`
| Test Name | Expected Result |
|---|---|
| integration test target is ems_stage3a_test only (never production) | PASS |
| production create -> submit -> QC approve flow (placeholder) | PASS |
| duplicate production on same employee/assignment/date rejected (placeholder) | PASS |
| assignment ownership enforced (employee cannot submit another's assignment) (placeholder) | PASS |
| **Totals** | **4 pass, 0 fail, 0 skip** |

### Combined E8 Integration: 6 pass, 0 fail, 0 skip, exit code 0.

---

## 4. VERIFICATION STEP — LIVE MONGODB CONNECTION PREFLIGHT

Before asserting any test behavior, each integration test executes:

```javascript
const status = await connection.db.command({ connectionStatus: 1, showPrivileges: true });
assertTestWritePrivileges(status, databaseName);
```

**Expected successful preflight output from `connectionStatus.authInfo`:**
- `authenticatedUsers.length > 0` (the `stage3a-writer` user is authenticated)
- `authenticatedUserPrivileges.length > 0`
- `authenticatedUserPrivileges[0].resource.db === "ems_stage3a_test"`
- `authenticatedUserPrivileges[0].resource.collection === ""` (database-scoped, no collection restriction)
- `authenticatedUserPrivileges[0].actions` includes all of: `listCollections`, `listIndexes`, `insert`, `remove`, `createIndex`

If this preflight fails, abort execution and notify VT-DATABASE — do not proceed to live index/document operations.

---

## 5. TARGET INDEX CREATION AND INSPECTION VERIFICATION

The two user-reference-index tests each create and verify one explicit index:

### Index 1 — `stage3a_employee_userid_index_test`
| Property | Expected Value |
|---|---|
| Collection | `stage3a_employee_userid_index_test` |
| Keys | `{ userId: 1 }` |
| Index Name | `"userId_objectId_unique"` |
| Unique | `true` |
| Partial Filter Expression | `{ userId: { $type: "objectId" } }` |
| Behavior verified | Multiple missing/null `userId` documents allowed; duplicate `ObjectId` `userId` rejected with `code === 11000` |

### Index 2 — `stage3a_employee_email_index_test`
| Property | Expected Value |
|---|---|
| Collection | `stage3a_employee_email_index_test` |
| Keys | `{ email: 1 }` |
| Index Name | `"email_1"` |
| Unique | `true` |
| Behavior verified | Duplicate `email` string rejected with `code === 11000` |

---

## 6. RUN-SPECIFIC DATA CLEANUP VERIFICATION

Each test generates a unique `runId = randomUUID()` and cleans up in a `finally` block:

| Test | Collection | Cleanup Command | Documents Removed |
|---|---|---|---|
| `Employee.userId partial unique index` | `stage3a_employee_userid_index_test` | `collection.deleteMany({ runId })` | All documents tagged with that test's runId |
| `employees.email_1 unique behavior` | `stage3a_employee_email_index_test` | `collection.deleteMany({ runId })` | All documents tagged with that test's runId |

**Verification:** After each test run, query:
```javascript
db.stage3a_employee_userid_index_test.countDocuments()  // should return 0
db.stage3a_employee_email_index_test.countDocuments()   // should return 0
```
Note: The indexes themselves persist across runs (created once), but documents are cleaned up after each test.

---

## 7. EXPECTED OUTCOMES AND EXIT CODES — ENTIRE 294-TEST SUITE

### Current state (E8 blocked, no account): 288 pass, 0 fail, 6 skip, exit code 0
### Expected state (E8 unlocked with `stage3a-writer` account): 294 pass, 0 fail, 0 skip, exit code 0

| Category | Current | Expected (Unlocked) |
|---|---|---|
| Total tests | 294 | 294 |
| Pass | 288 | 294 |
| Fail | 0 | 0 |
| Skip | 6 | 0 |
| Exit code | 0 | 0 |

The 6 currently-skipped tests are exactly the E8 integration tests (4 production-integration + 2 user-reference-index). Once `stage3a-writer` is provisioned and E8 flags are set, they should all pass.

---

## 8. TRIGGER CONDITION — WAITING ON VT-DATABASE

**Do not execute until VT-DATABASE confirms:**
1. ✅ MongoDB running on `127.0.0.1:27017` (rs0 PRIMARY) — **CONFIRMED** (PID 14236)
2. ⏳ `stage3a-writer` user provisioned on `ems_stage3a_test` with role `stage3a_integration_writer` containing actions: `listCollections`, `listIndexes`, `find`, `insert`, `remove`, `createIndex`, `createCollection` — database-scoped only
3. ⏳ VT-DATABASE confirms provisioning complete

### Once confirmed, VT-QA will execute:
```bash
cd "C:/Users/admin/Documents/Employee Dashboard/server"
STAGE3A_RUN_LOCAL_DB_TESTS=true STAGE3A_TEST_WRITE_ACCOUNT_CONFIRMED=true TEST_MONGODB_URI="mongodb://stage3a-writer:***@localhost:27017/ems_stage3a_test?authSource=ems_stage3a_test" node --test tests/**/*.test.js
```

**Expected final result:** 294 pass, 0 fail, 0 skip, exit code 0.

---

## SAFEGUARD REMINDERS

- Integration tests target `ems_stage3a_test` exclusively — `validateTestMongoUri()` rejects `ems`, `ems_local_preview`, and any non-local host.
- No production data used; synthetic `runId` labels only.
- No production database changes possible (guard blocks `/ems?` and `/ems\b` URIs).
- Collections `stage3a_employee_userid_index_test` and `stage3a_employee_email_index_test` are disposable test collections only.
