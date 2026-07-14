const productionRoutes = require("./routes/productionRoutes");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const authRoutes = require("./routes/authRoutes");


const app = express();

app.use(cors());

app.use(express.json());

app.use(cookieParser());

app.get("/", (req, res) => {
  res.send("Employee Dashboard API Running...");
});

app.use("/api/auth", authRoutes);
app.use("/api/production", productionRoutes);

module.exports = app;