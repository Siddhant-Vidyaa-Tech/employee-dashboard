# EMS Deployment Guide

## Overview
This document describes deployment procedures, rollback procedures, and environment management for the Employee Management System (EMS).

## Environment Tiers

| Tier   | Branch       | Purpose                              | MongoDB             |
|--------|--------------|--------------------------------------|---------------------|
| development | local     | Developer local dev                  | Local mongod        |
| staging    | staging    | Pre-production validation            | Staging cluster     |
| production | main       | Live QC/payroll endpoints            | Production cluster  |

## Branch Strategy

- `main`: Production code only. Protected branch.
- `staging`: Receives merged QC/payroll features; deployed to staging env.
- `feature/*`: Branched from staging, merged via PR to staging.
- `hotfix/*`: Branched from main, merged to main and staging.

## Promotion Path

feature/* -> PR -> staging (CI green required) -> staging deploy -> QA sign-off
-> PR/merge to main -> production deploy (manual approval)

## Rollback Procedures

### Rollback Triggers
- Health check `GET /` returns non-200 after deployment.
- Error rate > 5% 5xx responses for 5 consecutive minutes.
- Critical bug reported in production QC/payroll endpoints.
- Failed database migration.

### Rollback SLO
Rollback must be completed within 15 minutes of trigger detection.

### Rollback Steps — Backend
1. Identify last known-good deployment tag/commit.
2. Re-deploy previous build artifact from that tag/commit.
3. Restart backend service pointing to previous image/commit.
4. Verify health check `GET /` returns 200.
5. Verify smoke test: auth login returns 200/401 as expected.
6. Notify team via incident channel.
7. Create post-incident document (root cause, fix timeline, prevention).

### Rollback Steps — Frontend
1. Serve previous `dist/` build version from artifact or hosting rollback.
2. Verify frontend loads and API calls reach backend.

### Database Rollback Considerations
- EMS uses Mongoose + MongoDB. Migrations should be additive where possible.
- No destructive migrations deployed without a corresponding rollback
  migration script.
- If a bad migration is applied, run the rollback migration before
  re-deploying previous code.
- Point-in-time recovery: rely on MongoDB Atlas continuous backups.

## Authentication

- MongoDB runs with `--auth` and `--keyFile`.
- Credentials stored in `server/config/stage3a-test-credentials.env`
  (git-ignored, never committed).
- Never print or transmit credential values.

## Constraints

- No production deployment without separate CTO approval.
- No commits or pushes without approval.
- No Cloudflare production configuration changes.
- MongoDB bound to 127.0.0.1 only (not public).
- Staging uses synthetic/anonymized data only — no production data.
