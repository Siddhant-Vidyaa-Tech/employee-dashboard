// server/routes/cspRoutes.js
// Content Security Policy violation report endpoint.
// Report-Only mode: reports are collected but the policy is not enforced.

"use strict";

const express = require("express");
const { createCspController } = require("../controllers/cspController");

const router = express.Router();
const { handleReport } = createCspController();

// POST /api/v1/csp/report — receives CSP violation reports (Report-Only).
router.post("/report", handleReport);

module.exports = router;
