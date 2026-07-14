const express = require("express");

const router = express.Router();

const {
    createProduction
} = require("../controllers/productionController");

router.post("/create", createProduction);

module.exports = router;