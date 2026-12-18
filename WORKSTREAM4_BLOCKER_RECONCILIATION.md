# WORKSTREAM 4 — STAGING BLOCKER RECONCILIATION

## NOT VERIFIED QA Items (11 total) — Categorization

| # | ID | Item | Can Verify Locally? | Requires Live Staging? | Requires Paid Infra? | Basis |
|---|----|------|---------------------|------------------------|---------------------|-------|
| 1 | E-2 | Dashboard | ✅ Yes | — | — | Frontend dashboard component can be unit-tested with mock data; no live backend needed for component rendering |
| 2 | E-5 | Grievance submission | ✅ Yes | — | — | Grievance service RBAC tested in `grievance-functional.test.js`; create/resolve workflows testable with mocked repository |
| 3 | HR-6 | Grievance resolution | ✅ Yes | — | — | Same as E-5 — HR resolution workflow tested via service-level permissions |
| 4 | A-1 | Keyboard navigation | — | ✅ Yes | — | Requires live frontend interaction; cannot verify without running application |
| 5 | A-2 | Visible focus | — | ✅ Yes | — | Requires live frontend inspection with keyboard focus |
| 6 | A-3 | Colour contrast | — | ✅ Yes | — | Requires design inspection with rendered styles |
| 7 | A-6 | Screen-reader / semantic / responsive | — | ✅ Yes | — | Requires live frontend inspection with assistive technologies |
| 8 | P-1 | API response times | — | ✅ Yes | — | Requires live backend under load with real HTTP requests |
| 9 | P-2 | Database query performance | — | ✅ Yes | — | Requires live MongoDB with production-scale data volume |
| 10 | P-3 | Error rates | — | ✅ Yes | — | Requires live monitoring and error tracking |
| 11 | P-4 | Resource consumption | — | ✅ Yes | — | Requires live observation of CPU/memory under load |

## PARTIAL QA Items (5 total) — Categorization

| # | ID | Item | Can Verify Locally? | Requires Live Staging? | Basis |
|---|----|------|---------------------|------------------------|-------|
| 1 | PM-5 | Assign employees | ✅ Partially | — | Backend enforcement exists in `projectService.js`; full E2E assignment workflow not tested |
| 2 | PR-11 | Prorated targets | ✅ Partially | — | Target adjustment logic exists; full E2E mid-month joining not tested |
| 3 | A-4 | Form labels | ✅ Partially | — | Partial ARIA attributes present in `productionLogin.jsx` and `LoginPage.jsx` |
| 4 | A-5 | Accessible errors | ✅ Partially | — | Error display present in `LoginPage.jsx`; full accessibility not verified |
| 5 | P-5 | Concurrent submissions | ✅ Partially | — | Unit tests cover concurrency; not live load testing |

## Items Requiring Separate Infrastructure

| # | ID | Item | Required Infrastructure | Estimated Cost |
|---|----|------|------------------------|----------------|
| P-1 | API response times | Live backend + load testing tool | Render Starter ($7/mo) or local load testing |
| P-2 | Database query performance | Live MongoDB with data volume | MongoDB M0 (free) with seeded data |
| P-3 | Error rates | Live monitoring | Render logs (free tier) |
| P-4 | Resource consumption | Live observation | Render metrics (free tier) |
| A-1 to A-3, A-6 | Accessibility | Live frontend + assistive tech | Cloudflare Pages (free) + manual testing |

## Locally Verifiable Items (3 total)

| # | ID | Item | Local Verification Method |
|---|----|------|--------------------------|
| E-2 | Dashboard | Frontend component rendering test with mock data |
| E-5 | Grievance submission | Service-level RBAC test (existing `grievance-functional.test.js`) |
| HR-6 | Grievance resolution | Service-level RBAC test (existing `grievance-functional.test.js`) |

## Recommendation

- **3 items** (E-2, E-5, HR-6) can be verified locally through existing or new unit tests
- **8 items** (A-1, A-2, A-3, A-6, P-1, P-2, P-3, P-4) require live staging deployment — cannot be verified without provisioning
- **5 PARTIAL items** can be partially addressed locally but require live staging for full E2E verification
- No items require paid infrastructure specifically — free tier is sufficient for all local and staging verification
