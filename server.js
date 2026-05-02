require("dotenv").config();
const express = require("express");
const { Log } = require("./middleware/logger");
const requestLogger = require("./middleware/requestLogger");
const routes = require("./routes");
const db = require("./services/db");
const config = require("./config");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use(requestLogger);

// Mount all routes under /api
app.use("/api", routes);

// 404 handler
app.use(async (req, res) => {
  await Log("backend", "warn", "handler", `Route not found: ${req.method} ${req.originalUrl}`);
  res.status(404).json({ error: "Route not found" });
});

// Global error handler
app.use(async (err, req, res, next) => {
  await Log("backend", "error", "handler", `Unhandled error: ${err.message}`);
  res.status(500).json({ error: "Internal server error" });
});

async function startServer() {
  try {
    await db.connect();
    await Log("backend", "info", "service", "Starting server...");

    app.listen(config.port, async () => {
      await Log(
        "backend",
        "info",
        "service",
        `Server running on port ${config.port}`
      );
      console.log(`Server running on http://localhost:${config.port}`);
    });
  } catch (error) {
    await Log("backend", "fatal", "db", "Critical database connection failure");
    process.exit(1);
  }
}

startServer();