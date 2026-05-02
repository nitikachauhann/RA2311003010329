require("dotenv").config();
const axios = require("axios");
const { Log } = require("../middleware/logger");
const config = require("../config");

const BASE_URL = "http://20.207.122.201/evaluation-service";

function getAuthHeader() {
  return {
    Authorization: `Bearer ${process.env.ACCESS_TOKEN || config.accessToken}`,
    "Content-Type": "application/json",
  };
}

async function fetchDepots() {
  await Log("backend", "info", "service", "Fetching depots from API");
  try {
    const response = await axios.get(`${BASE_URL}/depots`, {
      headers: getAuthHeader(),
    });
    await Log(
      "backend",
      "info",
      "service",
      `Fetched ${response.data.depots?.length || 0} depots`
    );
    return response.data.depots;
  } catch (error) {
    const msg = error.response
      ? `Depots API error ${error.response.status}: ${JSON.stringify(error.response.data)}`
      : `Depots network error: ${error.message}`;
    await Log("backend", "error", "service", msg);
    throw new Error(msg);
  }
}

async function fetchVehicles() {
  await Log("backend", "info", "service", "Fetching vehicles from API");
  try {
    const response = await axios.get(`${BASE_URL}/vehicles`, {
      headers: getAuthHeader(),
    });
    await Log(
      "backend",
      "info",
      "service",
      `Fetched ${response.data.vehicles?.length || 0} vehicles`
    );
    return response.data.vehicles;
  } catch (error) {
    const msg = error.response
      ? `Vehicles API error ${error.response.status}: ${JSON.stringify(error.response.data)}`
      : `Vehicles network error: ${error.message}`;
    await Log("backend", "error", "service", msg);
    throw new Error(msg);
  }
}

/**
 * 0/1 Knapsack solver using dynamic programming
 * items: [{ taskId, impact, duration }]
 * capacity: MechanicHours (integer)
 * Returns: { selectedTasks, totalImpact, totalDuration }
 */
function solveKnapsack(items, capacity) {
  const n = items.length;

  // Build DP table: dp[i][w] = max impact using first i items with capacity w
  const dp = Array.from({ length: n + 1 }, () => new Array(capacity + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    const { impact, duration } = items[i - 1];
    for (let w = 0; w <= capacity; w++) {
      // Don't take item i
      dp[i][w] = dp[i - 1][w];
      // Take item i if it fits
      if (duration <= w) {
        const withItem = dp[i - 1][w - duration] + impact;
        if (withItem > dp[i][w]) {
          dp[i][w] = withItem;
        }
      }
    }
  }

  // Backtrack to find selected items
  const selectedTasks = [];
  let w = capacity;
  for (let i = n; i >= 1; i--) {
    if (dp[i][w] !== dp[i - 1][w]) {
      selectedTasks.push(items[i - 1].taskId);
      w -= items[i - 1].duration;
    }
  }

  const totalImpact = dp[n][capacity];
  const totalDuration = items
    .filter((item) => selectedTasks.includes(item.taskId))
    .reduce((sum, item) => sum + item.duration, 0);

  return { selectedTasks, totalImpact, totalDuration };
}

async function computeSchedule() {
  await Log("backend", "info", "service", "Starting schedule computation");

  const [depots, vehicles] = await Promise.all([fetchDepots(), fetchVehicles()]);

  await Log(
    "backend",
    "debug",
    "service",
    `Processing ${depots.length} depots with ${vehicles.length} vehicles`
  );

  const results = [];

  for (const depot of depots) {
    const depotId = depot.depotId || depot.id || depot.DepotID;
    const mechanicHours = Number(
  depot.mechanicHours || depot.MechanicHours || depot.mechanic_hours || 0
);

    await Log(
      "backend",
      "debug",
      "service",
      `Processing depot ${depotId} with capacity ${mechanicHours}`
    );

// Build items from ALL vehicles
// Step 1: Get vehicles for THIS depot only
const depotVehicles = vehicles.filter(
  (v) =>
    (v.depotId || v.DepotID || v.depot_id) === depotId
);

// Step 2: Extract tasks from those vehicles
const items = depotVehicles
  .flatMap((v) => v.tasks || v.Tasks || [])
  .map((task) => ({
    taskId: task.taskId || task.TaskID || task.id,
    impact: task.impact || task.Impact || 0,
    duration: task.duration || task.Duration || 0,
  }))
  .filter((item) => item.duration > 0);

if (items.length === 0) {
  await Log(
    "backend",
    "warn",
    "service",
    `No valid tasks available for depot ${depotId}`
  );
  results.push({
    depotId,
    selectedTasks: [],
    totalImpact: 0,
    totalDuration: 0,
  });
  continue;
}

await Log(
  "backend",
  "debug",
  "service",
  `Depot ${depotId}: running knapsack on ${items.length} tasks with capacity ${mechanicHours}`
);

    // Capacity must be integer for DP table
    const capacityInt = Math.floor(mechanicHours);

    const { selectedTasks, totalImpact, totalDuration } = solveKnapsack(
      items,
      capacityInt
    );

    await Log(
      "backend",
      "info",
      "service",
      `Depot ${depotId}: selected ${selectedTasks.length} tasks, totalImpact=${totalImpact}, totalDuration=${totalDuration}`
    );

    results.push({ depotId, selectedTasks, totalImpact, totalDuration });
  }

  await Log(
    "backend",
    "info",
    "service",
    `Schedule computation complete for ${results.length} depots`
  );

  return results;
}

module.exports = { computeSchedule };