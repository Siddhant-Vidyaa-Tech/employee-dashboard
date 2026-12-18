# EMS Backup and Recovery Policy

## Backup Schedule

| Type    | Frequency   | Retention   | Storage Location        |
|---------|-------------|-------------|-------------------------|
| Daily   | Every 24h   | 7 days      | Local backup directory  |
| Weekly  | Every Sunday| 4 weeks     | Local backup directory  |
| Monthly | 1st of month| 3 months    | Local backup directory  |
| Annual  | 1st of Jan  | 1 year      | Local backup directory  |

## Backup Method

- Tool: `mongodump` with `--gzip` compression
- Target: Local MongoDB instance (127.0.0.1:27017, replica set rs0)
- Authentication: `--keyFile` based replica-set authentication
- Data scope: All databases, with emphasis on `ems_stage3a_test` and `ems_local_preview`
- Output: Timestamped directories under backup root
- Compression: gzip (mongodump native --gzip flag)

## Backup Script

Location: `server/scripts/mongodump-backup.js`

Usage:
```
node mongodump-backup.js <MONGODB_URI> <BACKUP_ROOT>
```

Environment variables:
- `MONGODB_URI` — MongoDB connection string
- `BACKUP_ROOT` — Root directory for backups

## Backup Verification

Location: `server/scripts/verify-backup.js`

Validates:
- Directory structure existence
- Gzip integrity on all `.gz` files
- Metadata JSON parseability

Usage:
```
node verify-backup.js <BACKUP_DIR>
```

## Backup Failure Notifications

On backup failure:
1. Error logged to stdout/stderr with timestamp
2. Exit code set to 1
3. CI pipeline (`.github/workflows/ci.yml`) captures failure and blocks merge
4. Scheduled backup failure should trigger notification via configured channel
   (email/Slack/Telegram — to be configured by operations team)

## Retention Policy

| Tier    | Frequency   | Retention Period | Automated Cleanup |
|---------|-------------|------------------|-------------------|
| Daily   | Every 24h   | 7 days           | Yes (verify-backup.js retention logic) |
| Weekly  | Every Sunday| 4 weeks          | Yes               |
| Monthly | 1st of month| 3 months         | Yes               |
| Annual  | 1st of Jan  | 1 year           | Yes               |

Retention cleanup is applied by `applyRetentionPolicy()` in the backup script,
removing files older than the configured retention window for each tier.

## Payroll and Audit Record Protection

- Payroll records (production payroll data) stored in `ems_stage3a_test` and
  `ems_local_preview` databases — NEVER in production `ems` database
- Audit records protected by read-only mongodump (no write operations)
- Backup files contain only exported data; no modifications to source
- Credentials in `server/config/stage3a-test-credentials.env` are git-ignored
  and never committed
- Backup directories outside EMS repository (no accidental commits)

## Restoration Testing

Restoration tests performed by VT-DATABASE against isolated database:
- Verify collection counts match source
- Verify unique indexes (`users.emailNormalized`, `sessions.tokenHash`)
- Verify no production data overwrite during recovery tests

## Constraints

- No production database modifications
- No production deployment
- No commits or pushes without approval
- No Cloudflare production configuration changes
- MongoDB bound to 127.0.0.1 only (not public)
