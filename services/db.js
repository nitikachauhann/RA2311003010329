const { Log } = require("../middleware/logger");

// Mock in-memory database
const mockDB = {
  logs: [],
};

async function connect() {
  try {
    // Simulated DB connection
    await Log("backend", "info", "db", "Mock database connected successfully");
    return true;
  } catch (error) {
    await Log("backend", "fatal", "db", "Critical database connection failure");
    throw error;
  }
}

async function insertLog(entry) {
  try {
    mockDB.logs.push({ ...entry, id: mockDB.logs.length + 1, createdAt: new Date() });
    await Log("backend", "debug", "db", `Log entry inserted: ${JSON.stringify(entry)}`);
    return true;
  } catch (error) {
    await Log("backend", "error", "db", `Failed to insert log entry: ${error.message}`);
    throw error;
  }
}

async function getAllLogs() {
  try {
    await Log("backend", "debug", "db", "Fetching all log entries from mock DB");
    return mockDB.logs;
  } catch (error) {
    await Log("backend", "error", "db", `Failed to fetch logs: ${error.message}`);
    throw error;
  }
}

module.exports = { connect, insertLog, getAllLogs };