# EMS Staging Cost Estimate

**Document ID:** EMS_STAGING_COST_ESTIMATE.md  
**Version:** 1.0  
**Status:** Prepared for Director review (not yet provisioned)  
**Classification:** Internal — contains no secrets

## 1. Free Tier Cost Estimate ($0/month)

| Component | Provider | Plan | Monthly Cost | Limitations |
|-----------|----------|------|--------------|-------------|
| Frontend Hosting | Cloudflare Pages | Free | $0 | Build minutes, bandwidth limits |
| Backend Hosting | Render | Free Web Service | $0 | Service sleeps after inactivity |
| Database | MongoDB Atlas | M0 Free Cluster | $0 | 512 MB storage, shared resources |
| File Storage | None (disabled) | N/A | $0 | Document uploads disabled |
| Email | Development sink | N/A | $0 | No real email delivery |
| CI/CD | GitHub Actions | Free | $0 | Build minute limits |
| Domain | vidyaa-tech.com (existing) | N/A | $0 | Uses existing domain |
| SSL/TLS | Cloudflare/Render | Free | $0 | Automatic SSL |

**Total Free Tier: $0.00/month**

## 2. Free Tier Limitations

| Component | Limitation | Impact on EMS | Mitigation |
|-----------|------------|---------------|------------|
| Render Free | Service sleeps after ~15 min inactivity | ~30 second cold start on first request | Document cold-start behaviour; acceptable for pilot |
| MongoDB M0 | 512 MB storage, shared cluster | Limited data volume | Monitor storage; synthetic data only |
| Cloudflare Pages | Build minute limits | Limited deployment frequency | Monitor build usage; small frontend |
| File Storage | No dedicated free tier | Document uploads disabled initially | Evaluate Cloudflare R2 if needed |
| Email | No real delivery in test mode | No email notifications | Use development email sink |
| Backups | Free-tier backup limited | Limited restore options | Independent export procedure |
| Availability | Free-tier not production-grade | No SLA | Label environment as pilot-only |

## 3. Free Tier Capacity Assumptions

| Metric | Assumption | Justification |
|--------|------------|---------------|
| Concurrent users | 10-20 | Pilot-scale usage |
| Daily active users | 5-10 | Small pilot group |
| Daily production submissions | 50-100 | Low volume |
| Database storage | < 100 MB | Synthetic data only |
| Monthly builds | < 100 | Infrequent deployments |
| Monthly bandwidth | < 1 GB | Low traffic |

---

## 4. Paid Staging Upgrade Plan

### Scenario 1: Minimum Paid Staging ($19/month)

| Component | Provider | Plan | Monthly Cost (USD) | Monthly Cost (INR) |
|-----------|----------|------|-------------------|-------------------|
| Frontend | Cloudflare Pages | Free | $0 | ₹0 |
| Backend | Render | Starter ($7/mo) | $7 | ₹590 |
| Database | MongoDB Atlas | M0 Free | $0 | ₹0 |
| File Storage | Cloudflare R2 | Free (10 GB) | $0 | ₹0 |
| Email | Not configured | N/A | $0 | ₹0 |
| CI/CD | GitHub Actions | Free | $0 | ₹0 |
| **Total** | | | **$7/month** | **₹590/month** |

**Limitations Removed:**
- Backend no longer sleeps after inactivity
- Faster cold starts

**Capacity:**
- 20-50 concurrent users
- 200-500 daily production submissions
- < 500 MB database storage

**Upgrade Trigger:** Backend sleep affecting pilot usability

---

### Scenario 2: Recommended Paid Staging ($44/month)

| Component | Provider | Plan | Monthly Cost (USD) | Monthly Cost (INR) |
|-----------|----------|------|-------------------|-------------------|
| Frontend | Cloudflare Pages | Pro ($20/mo) | $20 | ₹1,680 |
| Backend | Render | Starter ($7/mo) | $7 | ₹590 |
| Database | MongoDB Atlas | M2 Shared ($9/mo) | $9 | ₹755 |
| File Storage | Cloudflare R2 | Free (10 GB) | $0 | ₹0 |
| Email | Not configured | N/A | $0 | ₹0 |
| CI/CD | GitHub Actions | Free | $0 | ₹0 |
| **Total** | | | **$36/month** | **₹3,025/month** |

**Limitations Removed:**
- Faster builds (Cloudflare Pages Pro)
- Dedicated database cluster (M2)
- Better build performance

**Capacity:**
- 50-100 concurrent users
- 1000+ daily production submissions
- < 5 GB database storage
- Email sink still used

**Upgrade Trigger:** Pilot expanding to more users, need for dedicated database

---

### Scenario 3: Higher-Capacity Paid Staging ($119/month)

| Component | Provider | Plan | Monthly Cost (USD) | Monthly Cost (INR) |
|-----------|----------|------|-------------------|-------------------|
| Frontend | Cloudflare Pages | Pro ($20/mo) | $20 | ₹1,680 |
| Backend | Render | Pro ($19/mo) | $19 | ₹1,596 |
| Database | MongoDB Atlas | M10 Shared ($59/mo) | $59 | ₹4,956 |
| File Storage | Cloudflare R2 | Paid ($0.015/GB) | $3 | ₹252 |
| Email | SendGrid | Free (100 emails/day) | $0 | ₹0 |
| CI/CD | GitHub Actions | Free | $0 | ₹0 |
| Monitoring | Included in Render Pro | Included | $0 | ₹0 |
| **Total** | | | **$101/month** | **₹8,484/month** |

**Limitations Removed:**
- Dedicated database cluster (M10)
- Private object storage (R2)
- Professional email delivery (SendGrid)
- Enhanced monitoring
- No service sleeping

**Capacity:**
- 100+ concurrent users
- 5000+ daily production submissions
- < 50 GB database storage
- Real email delivery for controlled testing

**Upgrade Trigger:** Pilot expanding to full department, need for real email, dedicated database performance

---

## 3. Upgrade Triggers

| Trigger | Recommended Action |
|---------|-------------------|
| Backend sleep affecting pilot usability | Upgrade to Render Starter ($7/mo) |
| Build times exceeding 10 minutes | Upgrade to Cloudflare Pages Pro ($20/mo) |
| Database storage exceeding 400 MB | Upgrade to MongoDB M2 ($9/mo) |
| Need for real email delivery | Subscribe to SendGrid |
| Need for private file storage | Subscribe to Cloudflare R2 paid |
| 100+ concurrent users | Upgrade to Render Pro ($19/mo) + MongoDB M10 ($59/mo) |

## 4. Migration Path

1. **Free Tier → Minimum Paid:** Upgrade Render to Starter ($7/mo) — eliminates cold starts
2. **Minimum → Recommended:** Add Cloudflare Pages Pro ($20/mo) + MongoDB M2 ($9/mo) — faster builds, dedicated DB
3. **Recommended → Higher-Capacity:** Add Render Pro ($19/mo), MongoDB M10 ($59/mo), R2 ($3/mo), SendGrid — full production-like staging

**Migration Steps:**
1. Export staging data from free tier
2. Provision paid resources
3. Import staging data to paid environment
4. Update environment variables
5. Update DNS/CNAME if custom domain used
6. Decommission free-tier resources

---

*Prices are estimates based on publicly available pricing as of the document date. Confirm current pricing with providers before subscribing.*
