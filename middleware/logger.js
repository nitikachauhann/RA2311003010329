require("dotenv").config();
const axios = require("axios");
const config = require("../config");

const VALID_STACKS = ["backend", "frontend"];

const VALID_LEVELS = ["debug", "info", "warn", "error", "fatal"];

const VALID_BACKEND_PACKAGES = [
  "cache",
  "controller",
  "cron_job",
  "db",
  "domain",
  "handler",
  "repository",
  "route",
  "service",
];

const VALID_COMMON_PACKAGES = ["auth", "config", "middleware", "utils"];

const VALID_PACKAGES = [...VALID_BACKEND_PACKAGES, ...VALID_COMMON_PACKAGES];

async function Log(stack, level, package_, message) {
  // Validate stack
  if (!VALID_STACKS.includes(stack)) {
    console.error(
      `[Log] Invalid stack: "${stack}". Allowed: ${VALID_STACKS.join(", ")}`
    );
    return;
  }

  // Validate level
  if (!VALID_LEVELS.includes(level)) {
    console.error(
      `[Log] Invalid level: "${level}". Allowed: ${VALID_LEVELS.join(", ")}`
    );
    return;
  }

  // Validate package
  if (!VALID_PACKAGES.includes(package_)) {
    console.error(
      `[Log] Invalid package: "${package_}". Allowed: ${VALID_PACKAGES.join(", ")}`
    );
    return;
  }

  // Validate message
  if (!message || typeof message !== "string" || message.trim() === "") {
    console.error("[Log] Invalid message: must be a non-empty string");
    return;
  }

  const token = process.env.ACCESS_TOKEN || config.accessToken;

  if (!token) {
    console.error("[Log] ACCESS_TOKEN is not set. Run auth first.");
    return;
  }

  const body = {
    stack: stack,
    level: level,
    package: package_,
    message: message,
  };

  try {
    const response = await axios.post(
      `${config.baseUrl}/logs`,
      body,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    );
    console.log(
      `[Log] Logged successfully [${stack}][${level}][${package_}]: ${message}`
    );
    return response.data;
  } catch (error) {
    if (error.response) {
      console.error(
        `[Log] API error ${error.response.status}: ${JSON.stringify(
          error.response.data
        )}`
      );
    } else {
      console.error(`[Log] Network error: ${error.message}`);
    }
  }
}

module.exports = { Log };