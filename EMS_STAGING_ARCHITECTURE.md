# EMS Staging Environment Architecture

**Document ID:** EMS_STAGING_ARCHITECTURE.md  
**Version:** 1.0  
**Status:** Prepared for Director review (not yet provisioned)  
**Classification:** Internal — contains no secrets

## 1. Target Architecture (Free Tier)

The EMS staging environment uses a free-tier, 3-tier architecture with clear separation between frontend, backend, and database.

```
┌─────────────────────────────────────────────────────────────────┐
│                    CLIENT LAYER                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Browser (Employee / HR / PM / QC / Admin)                │  │
│  │  URL: https://staging-ems.vidyaa-tech.com                 │  │
│  │  Hosting: Cloudflare Pages (Free)                         │  │
│  └───────────────────────────────────────────────────────────┘  │
│                           │ HTTPS (TLS 1.3)                    │
│                           ▼                                    │
└─────────────────────────────────────────────────────────────────┘
│                    API LAYER                                    │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Node.js + Express Backend                                │  │
│  │  URL: https://api-staging-ems.onrender.com                │  │
│  │  Hosting: Render Free Web Service                         │  │
│  └───────────────────────────────────────────────────────────┘  │
│                           │ HTTPS (TLS 1.3)                    │
│                           ▼                                    │
└─────────────────────────────────────────────────────────────────┘
│                    DATA LAYER                                   │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  MongoDB Atlas M0 Free Cluster                            │  │
│  │  Database: ems_staging                                    │  │
│  │  Hosting: MongoDB Atlas Cloud                             │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## 2. Component Interaction

| Component | Responsibility | Protocol | Authentication |
|-----------|---------------|----------|----------------|
| Cloudflare Pages | Frontend SPA (React/Vite) | HTTPS | Session cookie (ems_session) |
| Render Web Service | Express backend API | HTTPS (REST) | Session cookie + rate limiting |
| MongoDB Atlas M0 | Document database | MongoDB wire protocol | Username/password (scoped user) |

## 3. Data Flow

1. User accesses `https://staging-ems.vidyaa-tech.com` (Cloudflare Pages)
2. Frontend makes API calls to `https://api-staging-ems.onrender.com/api/v1/*`
3. Backend validates session cookie, enforces RBAC, queries MongoDB Atlas
4. Backend returns JSON responses to frontend
5. Frontend renders UI based on API responses

## 4. Network Boundaries

| Boundary | Control | Justification |
|----------|---------|---------------|
| Client → Frontend | Public HTTPS | Public website |
| Frontend → Backend | Public HTTPS + CORS | CORS_ORIGINS restricted to staging frontend domain |
| Backend → MongoDB | MongoDB wire protocol + TLS | IP allowlist (Render outbound IPs) |
| Backend → External | None (email sink only) | No external email delivery in staging |

## 5. Security Boundaries

| Boundary | Control |
|----------|---------|
| Staging ↔ Production | Completely separate databases, database users, session secrets, cookie names, API URLs |
| Staging Frontend ↔ Staging Backend | CORS restricted to staging frontend domain |
| Staging Backend ↔ Staging Database | MongoDB username/password, IP allowlist |
| Staging ↔ Internet | Public HTTPS only; no internal network exposure |

## 6. Assumptions

- Cloudflare Pages Free tier supports React/Vite SPA with `_redirects` fallback
- Render Free Web Service supports Node.js + Express with environment variables
- MongoDB Atlas M0 Free Cluster supports Mongoose connection
- Render outbound IPs can be added to MongoDB Atlas IP allowlist
- Render Free service sleeping after inactivity is acceptable for staging pilot

## 7. Known Limitations (Free Tier)

| Component | Limitation | Mitigation |
|-----------|------------|------------|
| Render Free | Service sleeps after ~15 min inactivity | Document cold-start behaviour; acceptable for pilot |
| MongoDB M0 | 512 MB storage, shared cluster | Monitor storage; synthetic data only |
| Cloudflare Pages | Build minute limits | Monitor build usage; small frontend |
| File storage | No dedicated free-tier storage | Initially disable document uploads |
| Email | No real delivery in test mode | Use development email sink |
| Backups | Free-tier backup limited | Independent export procedure |

---

*Do not provision any cloud resources until separate Director approval is obtained.*
