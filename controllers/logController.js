const { Log } = require("../middleware/logger");
const logService = require("../services/logService");

async function createLog(req, res) {
  const { stack, level, package: package_, message } = req.body;

  await Log("backend", "info", "controller", "createLog handler invoked");

  if (!stack || !level || !package_ || !message) {
    await Log(
      "backend",
      "error",
      "handler",
      "Missing required fields in request body"
    );
    return res.status(400).json({ error: "Missing required fields: stack, level, package, message" });
  }

  // Type check: message must be a string
  if (typeof message !== "string") {
    await Log("backend", "error", "handler", "received non-string, expected string for message");
    return res.status(400).json({ error: "message must be a string" });
  }

  try {
    const result = await logService.createLog(stack, level, package_, message);
    await Log("backend", "info", "controller", "createLog completed successfully");
    return res.status(200).json(result);
  } catch (error) {
    await Log("backend", "error", "controller", `createLog failed: ${error.message}`);
    return res.status(400).json({ error: error.message });
  }
}

async function getLogs(req, res) {
  await Log("backend", "info", "controller", "getLogs handler invoked");

  try {
    const logs = await logService.getLogs();
    await Log("backend", "info", "controller", `getLogs returned ${logs.length} entries`);
    return res.status(200).json({ logs });
  } catch (error) {
    await Log("backend", "error", "controller", `getLogs failed: ${error.message}`);
    return res.status(500).json({ error: "Internal server error" });
  }
}

module.exports = { createLog, getLogs };