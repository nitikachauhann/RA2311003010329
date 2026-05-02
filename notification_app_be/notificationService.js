require("dotenv").config();
const axios = require("axios");
const { Log } = require("../middleware/logger");
const config = require("../config");

const BASE_URL = "http://20.207.122.201/evaluation-service";

// Priority weights by notification type
const TYPE_WEIGHTS = {
  Placement: 30,
  Result: 20,
  Event: 10,
};

function getAuthHeader() {
  return {
    Authorization: `Bearer ${process.env.ACCESS_TOKEN || config.accessToken}`,
    "Content-Type": "application/json",
  };
}

async function fetchNotifications() {
  await Log("backend", "info", "service", "Fetching notifications from API");
  try {
    const response = await axios.get(`${BASE_URL}/notifications`, {
      headers: getAuthHeader(),
    });
    const data = Array.isArray(response.data)
      ? response.data
      : response.data.notifications || response.data.data || [];
    await Log(
      "backend",
      "info",
      "service",
      `Fetched ${data.length} notifications`
    );
    return data;
  } catch (error) {
    const msg = error.response
      ? `Notifications API error ${error.response.status}: ${JSON.stringify(error.response.data)}`
      : `Notifications network error: ${error.message}`;
    await Log("backend", "error", "service", msg);
    throw new Error(msg);
  }
}

/**
 * Min-heap implementation for top-K selection
 * Stores items as { priority, notification }
 */
class MinHeap {
  constructor() {
    this.heap = [];
  }

  size() {
    return this.heap.length;
  }

  peek() {
    return this.heap[0];
  }

  push(item) {
    this.heap.push(item);
    this._bubbleUp(this.heap.length - 1);
  }

  pop() {
    const top = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this._sinkDown(0);
    }
    return top;
  }

  _bubbleUp(i) {
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (this.heap[parent].priority > this.heap[i].priority) {
        [this.heap[parent], this.heap[i]] = [this.heap[i], this.heap[parent]];
        i = parent;
      } else {
        break;
      }
    }
  }

  _sinkDown(i) {
    const n = this.heap.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      if (left < n && this.heap[left].priority < this.heap[smallest].priority) {
        smallest = left;
      }
      if (right < n && this.heap[right].priority < this.heap[smallest].priority) {
        smallest = right;
      }
      if (smallest !== i) {
        [this.heap[smallest], this.heap[i]] = [this.heap[i], this.heap[smallest]];
        i = smallest;
      } else {
        break;
      }
    }
  }
}

/**
 * Compute priority score for a notification
 * Priority = typeWeight + recencyScore
 * recencyScore: higher for more recent (normalized to 0-10 range)
 */
function computePriority(notification, now, minTime, maxTime) {
  const type = notification.type || notification.Type || notification.notificationType || "";
  const typeWeight = TYPE_WEIGHTS[type] || 0;

  const createdAtRaw =
    notification.Timestamp || 
    notification.timestamp ||
    notification.createdAt ||
    notification.created_at ||
    null;

  let recencyScore = 0;
  if (createdAtRaw) {
    const createdAt = new Date(createdAtRaw).getTime();
    if (maxTime !== minTime) {
      // Normalize to 0-10: most recent gets 10
      recencyScore = ((createdAt - minTime) / (maxTime - minTime)) * 10;
    } else {
      recencyScore = 10;
    }
  }

  return typeWeight + recencyScore;
}

/**
 * Returns top 10 notifications by Priority = typeWeight + recencyScore
 * Uses min-heap for O(N log K) efficiency
 */
async function getTop10Notifications() {
  await Log(
    "backend",
    "info",
    "service",
    "Computing top 10 priority notifications"
  );

  const notifications = await fetchNotifications();

  if (notifications.length === 0) {
    await Log("backend", "warn", "service", "No notifications to rank");
    return [];
  }

  // Compute time bounds for recency normalization
  const now = Date.now();
  let minTime = Infinity;
  let maxTime = -Infinity;

  for (const n of notifications) {
    const raw =
      n.createdAt || n.created_at || n.timestamp || n.CreatedAt || null;
    if (raw) {
      const t = new Date(raw).getTime();
      if (t < minTime) minTime = t;
      if (t > maxTime) maxTime = t;
    }
  }

  if (minTime === Infinity) {
    // No timestamps found — fall back to type weight only
    minTime = now;
    maxTime = now;
    await Log(
      "backend",
      "warn",
      "service",
      "No timestamps found in notifications; using type weight only"
    );
  }

  await Log(
    "backend",
    "debug",
    "service",
    `Processing ${notifications.length} notifications through min-heap (K=10)`
  );

  // Min-heap of size K=10
  const K = 10;
  const heap = new MinHeap();

  for (const notification of notifications) {
    const priority = computePriority(notification, now, minTime, maxTime);

    if (heap.size() < K) {
      heap.push({ priority, notification });
    } else if (priority > heap.peek().priority) {
      heap.pop();
      heap.push({ priority, notification });
    }
  }

  // Extract results sorted descending by priority
  const results = [];
  while (heap.size() > 0) {
    results.push(heap.pop());
  }
  results.sort((a, b) => {
  if (b.priority !== a.priority) return b.priority - a.priority;

  return new Date(b.notification.Timestamp || 0) -
         new Date(a.notification.Timestamp || 0);
});

  await Log(
    "backend",
    "info",
    "service",
    `Top ${results.length} notifications computed`
  );

  return results.map((r) => ({
    priority: parseFloat(r.priority.toFixed(4)),
    notification: r.notification,
  }));
}

/**
 * For streaming data: call this to insert a new notification
 * into an existing min-heap of size K and return updated heap.
 * This is the O(log K) streaming update pattern.
 */
function streamInsert(heap, notification, K, minTime, maxTime) {
  const now = Date.now();
  const priority = computePriority(notification, now, minTime, maxTime);
  if (heap.size() < K) {
    heap.push({ priority, notification });
  } else if (priority > heap.peek().priority) {
    heap.pop();
    heap.push({ priority, notification });
  }
  return heap;
}

module.exports = { getTop10Notifications, MinHeap, streamInsert };