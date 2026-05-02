const { Log } = require("../middleware/logger");
const { computeSchedule } = require("../services/depotService");

async function getSchedule(req, res) {
  await Log("backend", "info", "controller", "getSchedule handler invoked");

  try {
    await Log(
      "backend",
      "debug",
      "controller",
      "Delegating to depotService.computeSchedule"
    );

    const schedule = await computeSchedule();

    await Log(
      "backend",
      "info",
      "controller",
      `getSchedule returning ${schedule.length} depot results`
    );

    return res.status(200).json(schedule);
  } catch (error) {
    await Log(
      "backend",
      "error",
      "controller",
      `getSchedule failed: ${error.message}`
    );
    return res.status(500).json({ error: error.message });
  }
}

module.exports = { getSchedule };