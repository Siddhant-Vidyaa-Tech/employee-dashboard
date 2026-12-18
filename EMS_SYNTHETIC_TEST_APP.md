# EMS Staging — Synthetic Test Application for PoC

**Document ID:** EMS_SYNTHETIC_TEST_APP  
**Version:** 1.0  
**Status:** PREPARATION ONLY — NOT DEPLOYED  
**Prepared by:** VT-Chief (@vidyaa-tech--cto)  
**Date:** 2026-12-18  

---

## Purpose

This synthetic test application will be used to verify:
1. Node.js 20.19.0+ compatibility with Express 5 and Mongoose 9
2. MongoDB Atlas M0 connectivity over TLS
3. Outbound network connectivity from candidate hosting providers
4. Whether outbound IP addresses are static or dynamic

**No production data, no production credentials, no repository modifications.**

---

## Synthetic Test Application Structure

```
synthetic-test/
├── package.json
├── server.js
├── .env.example
└── README.md
```

---

## package.json

```json
{
  "name": "ems-synthetic-test",
  "version": "1.0.0",
  "description": "Synthetic test application for staging environment proof of concept",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "test": "node --test"
  },
  "dependencies": {
    "express": "^5.2.1",
    "mongoose": "^9.7.2",
    "dotenv": "^17.4.2"
  }
}
```

---

## server.js

```javascript
const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
app.use(express.json());

// Health check endpoint
app.get('/', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// MongoDB connection test endpoint
app.get('/api/test-db', async (req, res) => {
  try {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      return res.status(500).json({ error: 'MONGODB_URI not configured' });
    }
    
    await mongoose.connect(uri, {
      dbName: 'ems_staging',
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
    
    const result = await mongoose.connection.db.admin().command({ ping: 1 });
    await mongoose.connection.close();
    
    res.json({ 
      status: 'connected', 
      database: 'ems_staging',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ 
      error: error.message,
      code: error.code
    });
  }
});

// Outbound IP discovery endpoint
app.get('/api/test-ip', async (req, res) => {
  try {
    const response = await fetch('https://api.ipify.org?format=json');
    const data = await response.json();
    res.json({ outboundIp: data.ip, timestamp: new Date().toISOString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Synthetic test app running on port ${PORT}`);
});
```

---

## .env.example

```
# Synthetic test application environment variables
# DO NOT commit real credentials
# Copy to .env and replace with actual values for testing

NODE_ENV=staging
PORT=5000
# MONGODB_URI must be provided via secure channel - DO NOT COMMIT
# MONGODB_URI=mongodb+srv://ems_staging_app:PASSWORD@cluster.region.mongodb.net/ems_staging?retryWrites=true&w=majority
MONGODB_DB_NAME=ems_staging
```

---

## README.md

```markdown
# EMS Synthetic Test Application

## Purpose

This is a minimal synthetic test application used to verify staging environment
connectivity. It does NOT contain any production data or credentials.

## Usage

1. Copy `.env.example` to `.env`
2. Set `MONGODB_URI` via secure channel (not in this file)
3. Run `npm install`
4. Run `npm start`
5. Visit `http://localhost:5000/` for health check
6. Visit `http://localhost:5000/api/test-db` to test MongoDB Atlas connectivity
7. Visit `http://localhost:5000/api/test-ip` to discover outbound IP address

## Constraints

- No production data
- No production credentials
- No repository modifications
- No Atlas IP Access List changes during this phase
- Synthetic test data only
- MONGODB_URI via secure channel only
- Temporary IP allowlist entries (removed after testing)
```

---

## Test Scenarios

### Scenario 1: Local Development Test

1. Copy `.env.example` to `.env`
2. Set `MONGODB_URI` to Atlas staging connection string (via secure channel)
3. Run `npm install`
4. Run `npm start`
5. Visit `http://localhost:5000/` for health check
6. Visit `http://localhost:5000/api/test-db` to test MongoDB Atlas connectivity
7. Visit `http://localhost:5000/api/test-ip` to discover outbound IP address

### Scenario 2: Outbound IP Discovery

1. Run the application locally
2. Visit `http://localhost:5000/api/test-ip`
3. Record the outbound IP address
4. This is the IP that would need to be added to Atlas IP Access List

### Scenario 3: Provider Deployment Test (When Credentials Available)

1. Deploy to CoalByte or EthioDeploy
2. Visit `http://<provider-url>/api/test-ip`
3. Record the provider's outbound IP
4. Add IP to Atlas IP Access List (via secure channel)
5. Visit `http://<provider-url>/api/test-db`
6. Verify connection succeeds
7. Remove IP from Atlas allowlist after testing

---

## Security Constraints

- ❌ No production data
- ❌ No production credentials
- ❌ No repository modifications
- ❌ No Atlas IP Access List changes during this phase
- ✅ Synthetic test data only
- ✅ MONGODB_URI via secure channel only
- ✅ Temporary IP allowlist entries (removed after testing)