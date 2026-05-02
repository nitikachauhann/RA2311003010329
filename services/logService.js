const { Log } = require("../middleware/logger");
const db = require("./db");

const VALID_STACKS = ["backend", "frontend"];
const VALID_LEVELS = ["debug", "info", "warn", "error", "fatal"];
const VALID_PACKAGES = [
  "cache", "controller", "cron_job", "db", "domain",
  "handler", "repository", "route", "service",
  "auth", "config", "middleware", "utils",
];

async function createLog(stack, level, package_, message) {
  await Log("backend", "info", "service", `createLog called: [${stack}][${level}][${package_}]`);

  // Validate inputs
  if (!VALID_STACKS.includes(stack)) {
    await Log("backend", "warn", "service", `Invalid stack value: ${stack}`);
    throw new Error(`Invalid stack: ${stack}`);
  }

  if (!VALID_LEVELS.includes(level)) {
    await Log("backend", "warn", "service", `Invalid level value: ${level}`);
    throw new Error(`Invalid level: ${level}`);
  }

  if (!VALID_PACKAGES.includes(package_)) {
    await Log("backend", "warn", "service", `Invalid package value: ${package_}`);
    throw new Error(`Invalid package: ${package_}`);
  }

  if (!message || typeof message !== "string" || message.trim() === "") {
    await Log("backend", "warn", "service", "Invalid or empty message");
    throw new Error("Invalid message");
  }

  // Call Log() — hits the external API
  await Log(stack, level, package_, message);

  // Persist to mock DB
  await db.insertLog({ stack, level, package: package_, message });

  await Log("backend", "info", "service", "Log entry processed and stored");
  return { success: true, message: "Log recorded" };
}

async function getLogs() {
  await Log("backend", "info", "service", "getLogs called");
  const logs = await db.getAllLogs();
  return logs;
}

module.exports = { createLog, getLogs };