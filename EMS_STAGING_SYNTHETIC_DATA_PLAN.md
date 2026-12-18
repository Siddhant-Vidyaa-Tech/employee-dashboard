# EMS Staging Synthetic Data Plan

**Document ID:** EMS_STAGING_SYNTHETIC_DATA_PLAN.md  
**Version:** 1.0  
**Status:** Prepared for Director review (not yet provisioned)  
**Classification:** Internal — contains only synthetic data examples

## 1. Data Principles

- **No production data:** No real employee records, no real salaries, no real PII
- **Clearly synthetic:** All names, emails, phone numbers are obviously fictitious
- **Role coverage:** At least one user per role (Admin, HR, PM, QC Reviewer, Employee)
- **Workflow coverage:** Each major workflow exercised with synthetic data
- **Reset capability:** Synthetic data can be reset without affecting production

## 2. Synthetic Employee Data

### Employees

| Employee ID | Name (Synthetic) | Email (Synthetic) | Role | Department | Status |
|-------------|-----------------|-------------------|------|------------|--------|
| EMP-STG-001 | Alex Testing | alex.testing@example.test | Admin | IT | Active |
| EMP-STG-002 | Blair Sample | blair.sample@example.test | HR | Human Resources | Active |
| EMP-STG-003 | Casey Demo | casey.demo@example.test | Project Manager | Projects | Active |
| EMP-STG-004 | Dana Example | dana.example@example.test | QC Reviewer | Quality Control | Active |
| EMP-STG-005 | Evan Sample | evan.sample@example.test | Employee | Data Operations | Active |
| EMP-STG-006 | Fiona Test | fiona.test@example.test | Employee | Data Operations | Active |
| EMP-STG-007 | Glen Demo | glen.demo@example.test | Employee | Data Operations | Pending Verification |
| EMP-STG-008 | Harper Sample | harper.sample@example.test | Employee | Data Operations | Terminated |

### Projects

| Project ID | Name (Synthetic) | Unit Cost | Target (Daily) | Status |
|------------|-----------------|-----------|----------------|--------|
| PROJ-STG-001 | Alpha Data Processing | $0.50/unit | 500 | Active |
| PROJ-STG-002 | Beta Document Review | $0.75/unit | 300 | Active |
| PROJ-STG-003 | Gamma Content Moderation | $1.00/unit | 200 | Active |

### Sub-Projects

| Sub-Project ID | Name (Synthetic) | Project ID | Unit Cost | Target (Daily) |
|----------------|-----------------|------------|-----------|----------------|
| SUB-STG-001 | Alpha - Batch A | PROJ-STG-001 | $0.50 | 200 |
| SUB-STG-002 | Alpha - Batch B | PROJ-STG-001 | $0.50 | 200 |
| SUB-STG-003 | Beta - Standard | PROJ-STG-002 | $0.75 | 150 |
| SUB-STG-004 | Beta - Express | PROJ-STG-002 | $0.75 | 100 |
| SUB-STG-005 | Gamma - Tier 1 | PROJ-STG-003 | $1.00 | 100 |
| SUB-STG-006 | Gamma - Tier 2 | PROJ-STG-003 | $1.00 | 50 |

### Employee Assignments

| Assignment ID | Employee ID | Project ID | Sub-Project ID | Assigned Date | Status |
|---------------|-------------|------------|----------------|---------------|--------|
| ASN-STG-001 | EMP-STG-005 | PROJ-STG-001 | SUB-STG-001 | 2026-01-01 | Active |
| ASN-STG-002 | EMP-STG-005 | PROJ-STG-002 | SUB-STG-003 | 2026-01-15 | Active |
| ASN-STG-003 | EMP-STG-006 | PROJ-STG-001 | SUB-STG-002 | 2026-01-01 | Active |
| ASN-STG-004 | EMP-STG-006 | PROJ-STG-003 | SUB-STG-005 | 2026-02-01 | Active |
| ASN-STG-005 | EMP-STG-007 | PROJ-STG-002 | SUB-STG-004 | 2026-03-01 | Pending Verification |

## 3. Production Data Scenarios

### Production Records

| Record ID | Employee | Sub-Project | Date | Quantity | Target | Status | Approved Qty | Lag |
|-----------|----------|-------------|------|----------|--------|--------|--------------|-----|
| PROD-STG-001 | EMP-STG-005 | SUB-STG-001 | 2026-06-01 | 180 | 200 | Approved | 180 | +20 |
| PROD-STG-002 | EMP-STG-005 | SUB-STG-001 | 2026-06-02 | 220 | 200 | Approved | 220 | -20 |
| PROD-STG-003 | EMP-STG-005 | SUB-STG-001 | 2026-06-03 | 150 | 200 | Pending | null | +50 |
| PROD-STG-004 | EMP-STG-005 | SUB-STG-001 | 2026-06-04 | 100 | 200 | Rejected | 0 | +100 |
| PROD-STG-005 | EMP-STG-005 | SUB-STG-001 | 2026-06-05 | 180 | 200 | Partially Approved | 150 | +50 |
| PROD-STG-006 | EMP-STG-006 | SUB-STG-002 | 2026-06-01 | 150 | 200 | Approved | 150 | +50 |
| PROD-STG-007 | EMP-STG-006 | SUB-STG-002 | 2026-06-02 | 250 | 200 | Approved | 250 | -50 |

### QC Review Records

| Review ID | Production ID | Reviewer | Decision | Approved Qty | Reason | Date |
|-----------|--------------|----------|----------|--------------|--------|------|
| QC-STG-001 | PROD-STG-001 | EMP-STG-004 | Approved | 180 | Meets quality standard | 2026-06-01 |
| QC-STG-002 | PROD-STG-002 | EMP-STG-004 | Approved | 220 | Exceeds target | 2026-06-02 |
| QC-STG-003 | PROD-STG-003 | EMP-STG-004 | Pending | null | Awaiting review | — |
| QC-STG-004 | PROD-STG-004 | EMP-STG-004 | Rejected | 0 | Quality below standard | 2026-06-04 |
| QC-STG-005 | PROD-STG-005 | EMP-STG-004 | Partially Approved | 150 | Partial quality issues | 2026-06-05 |

## 4. Leave Data

| Leave ID | Employee | Type | Start Date | End Date | Days | Status |
|----------|----------|------|------------|----------|------|--------|
| LEAVE-STG-001 | EMP-STG-005 | Annual | 2026-06-10 | 2026-06-12 | 3 | Approved |
| LEAVE-STG-002 | EMP-STG-006 | Medical | 2026-06-15 | 2026-06-15 | 1 | Approved |
| LEAVE-STG-003 | EMP-STG-007 | Annual | 2026-07-01 | 2026-07-05 | 5 | Pending |

## 5. Grievance Data

| Grievance ID | Employee | Category | Description | Status | Resolution |
|--------------|----------|----------|-------------|--------|------------|
| GRV-STG-001 | EMP-STG-005 | Payroll | Payslip deduction clarification | In Progress | Pending HR review |
| GRV-STG-002 | EMP-STG-006 | IT Support | VPN access during WFH | Resolved | VPN profile reset |

## 6. Payslip Data

| Payslip ID | Employee | Month | Basic | Allowances | Deductions | Net | Status |
|------------|----------|-------|-------|------------|------------|-----|--------|
| PAY-STG-001 | EMP-STG-005 | 2026-05 | $2000 | $300 | $100 | $2200 | Generated |
| PAY-STG-002 | EMP-STG-006 | 2026-05 | $1800 | $270 | $90 | $1980 | Generated |

## 7. Data Seeding Script

**File:** `scripts/seed-staging-data.js` (to be created)

**Requirements:**
- Connects to `ems_staging` database only
- Cannot connect to production database (`ems`)
- Uses synthetic data only
- Idempotent (can be run multiple times)
- Includes reset function (deletes all staging data)
- Includes validation (verifies data integrity after seeding)

**Reset Safety:**
```javascript
// Safety check: refuse to run if NODE_ENV=production
if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to seed production database');
}
```

## 8. Data Reset Procedure

| Step | Action |
|------|--------|
| 1 | Connect to `ems_staging` database |
| 2 | Delete all synthetic data (employees, projects, production, leave, grievances, payslips) |
| 3 | Re-seed with fresh synthetic data |
| 4 | Validate data integrity |
| 5 | Report counts per collection |

## 9. Data Isolation Verification

| Check | Expected Result |
|-------|-----------------|
| No production employee names in staging | All names are clearly synthetic (EMP-STG-XXX pattern) |
| No production salary values | All salaries are round synthetic numbers |
| No production phone numbers | All phones use example.test domain |
| No production email domains | All emails use example.test domain |
| Staging database name is `ems_staging` | Confirmed in connection string |
| Production database name is `ems` | Different from staging |

---

*Do not seed production data. Staging uses synthetic data only.*
