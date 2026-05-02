# Campus Notification System — Design Document

---

## STAGE 1: API DESIGN

### REST Endpoints

---

#### 1. Get Notifications

**GET** `/api/notifications`

**Headers:**
```
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Query Parameters:**
| Parameter  | Type    | Required | Description                            |
|------------|---------|----------|----------------------------------------|
| studentId  | integer | yes      | ID of the student                      |
| isRead     | boolean | no       | Filter by read status                  |
| type       | string  | no       | Filter: Placement, Result, Event       |
| page       | integer | no       | Page number (default: 1)               |
| limit      | integer | no       | Items per page (default: 20, max: 100) |

**Response (200 OK):**
```json
{
  "notifications": [
    {
      "notificationId": 1,
      "studentId": 1042,
      "type": "Placement",
      "title": "Infosys Drive on 10th June",
      "message": "Register before 5th June",
      "isRead": false,
      "createdAt": "2025-06-01T10:00:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 85,
    "totalPages": 5
  }
}
```

**Response (401 Unauthorized):**
```json
{ "error": "Invalid or expired token" }
```

---

#### 2. Mark Notification as Read

**PATCH** `/api/notifications/:notificationId/read`

**Headers:**
```
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Path Parameters:**
| Parameter      | Type    | Required | Description       |
|----------------|---------|----------|-------------------|
| notificationId | integer | yes      | Notification ID   |

**Request Body:**
```json
{
  "studentId": 1042
}
```

**Response (200 OK):**
```json
{
  "notificationId": 1,
  "isRead": true,
  "updatedAt": "2025-06-01T12:30:00Z"
}
```

**Response (404 Not Found):**
```json
{ "error": "Notification not found" }
```

**Response (403 Forbidden):**
```json
{ "error": "This notification does not belong to the requesting student" }
```

---

#### 3. Push Notification (Admin)

**POST** `/api/notifications`

**Headers:**
```
Authorization: Bearer <admin_access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "type": "Placement",
  "title": "Amazon Campus Drive",
  "message": "Eligible: CSE, IT. Venue: Seminar Hall A. Date: June 15.",
  "targetStudentIds": [1042, 1043, 1044],
  "scheduledAt": "2025-06-05T09:00:00Z"
}
```

**Response (201 Created):**
```json
{
  "jobId": "job_abc123",
  "status": "queued",
  "recipientCount": 3,
  "scheduledAt": "2025-06-05T09:00:00Z"
}
```

**Response (400 Bad Request):**
```json
{ "error": "targetStudentIds must be a non-empty array" }
```

---

### Real-Time System Design

#### Approach: Server-Sent Events (SSE)

SSE is preferred over WebSockets for this use case because:
- Notifications are unidirectional: server → client
- SSE works over plain HTTP (no protocol upgrade needed)
- Native browser reconnect on disconnect
- Lower server complexity than WebSocket

#### SSE Endpoint

**GET** `/api/notifications/stream`

**Headers:**
```
Authorization: Bearer <access_token>
Accept: text/event-stream
Cache-Control: no-cache
```

**Server Response (streaming):**
```
HTTP/1.1 200 OK
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive

event: notification
data: {"notificationId":42,"type":"Placement","title":"Deloitte Drive","message":"Register now","createdAt":"2025-06-01T11:00:00Z"}

event: ping
data: {"ts":1717235400000}
```

**Client-side (example):**
```javascript
const es = new EventSource('/api/notifications/stream', {
  headers: { Authorization: 'Bearer <token>' }
});
es.addEventListener('notification', (e) => {
  const n = JSON.parse(e.data);
  // update UI
});
```

#### When a notification is pushed:
1. Admin calls `POST /api/notifications`
2. API validates payload and enqueues job (RabbitMQ / BullMQ)
3. Worker picks up job, inserts rows into DB
4. Worker publishes event to Redis Pub/Sub channel `notifications:<studentId>`
5. SSE connection handler subscribed to that channel pushes event to client

---

## STAGE 2: DATABASE DESIGN

### Database Choice: PostgreSQL

**Rationale:**
- ACID compliance critical for reliable delivery tracking
- Strong support for composite indexes and partial indexes
- Native JSON support for flexible metadata
- `pg_notify` pairs cleanly with SSE real-time layer

---

### Schema

```sql
-- Students (reference table, simplified)
CREATE TABLE students (
  student_id   SERIAL PRIMARY KEY,
  name         VARCHAR(100) NOT NULL,
  email        VARCHAR(150) UNIQUE NOT NULL,
  department   VARCHAR(50),
  created_at   TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Notification templates / broadcast records
CREATE TABLE notifications (
  notification_id  SERIAL PRIMARY KEY,
  type             VARCHAR(20) NOT NULL CHECK (type IN ('Placement', 'Result', 'Event')),
  title            VARCHAR(200) NOT NULL,
  message          TEXT NOT NULL,
  created_by       INTEGER REFERENCES students(student_id),
  scheduled_at     TIMESTAMP,
  created_at       TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Per-student delivery tracking
CREATE TABLE student_notifications (
  id               SERIAL PRIMARY KEY,
  student_id       INTEGER NOT NULL REFERENCES students(student_id),
  notification_id  INTEGER NOT NULL REFERENCES notifications(notification_id),
  is_read          BOOLEAN NOT NULL DEFAULT FALSE,
  read_at          TIMESTAMP,
  delivered_at     TIMESTAMP,
  created_at       TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, notification_id)
);
```

---

### Core Queries

```sql
-- Get unread notifications for a student, newest first
SELECT
  sn.id,
  n.notification_id,
  n.type,
  n.title,
  n.message,
  sn.is_read,
  n.created_at
FROM student_notifications sn
JOIN notifications n ON n.notification_id = sn.notification_id
WHERE sn.student_id = $1
  AND sn.is_read = FALSE
ORDER BY n.created_at DESC
LIMIT $2 OFFSET $3;

-- Mark a notification as read
UPDATE student_notifications
SET is_read = TRUE, read_at = NOW()
WHERE student_id = $1
  AND notification_id = $2
RETURNING id, is_read, read_at;

-- Insert notification delivery rows (batch)
INSERT INTO student_notifications (student_id, notification_id, delivered_at)
SELECT unnest($1::int[]), $2, NOW()
ON CONFLICT (student_id, notification_id) DO NOTHING;

-- Count unread per student
SELECT COUNT(*) FROM student_notifications
WHERE student_id = $1 AND is_read = FALSE;
```

---

### Scaling Issues and Solutions

| Issue | Cause | Solution |
|---|---|---|
| Hot student rows | Every request reads `student_notifications` for the same popular student | Cache unread counts in Redis; invalidate on write |
| Large fan-out | Sending to 10,000 students on one notification creates 10k INSERT rows | Use batch INSERT with `unnest()`, enqueue as a background job |
| Table bloat | `student_notifications` grows by recipients × notifications indefinitely | Partition by `created_at` (monthly); archive old data |
| Read contention | Many students polling simultaneously locks pages | Read replicas for SELECT queries; primary only for writes |
| Index bloat | Frequent UPDATEs on `is_read` cause dead tuples | Run `VACUUM ANALYZE` on schedule; use `fillfactor = 70` on this table |

---

## STAGE 3: QUERY OPTIMIZATION

### The Query Under Analysis

```sql
SELECT *
FROM notifications
WHERE studentID = 1042
  AND isRead = false
ORDER BY createdAt DESC;
```

---

### Is it Correct?

Functionally yes — it returns unread notifications for a student, ordered newest first. However it has two problems:

1. **`SELECT *`** — fetches all columns including potentially large `message` TEXT fields. Should select only needed columns.
2. **No LIMIT** — on a student with thousands of notifications this returns every row, sending all of them over the wire.

---

### Why It Is Slow

Without an index, PostgreSQL performs a **sequential scan** of the entire `student_notifications` table. For a table with 1 million rows:
- Every row is read and tested against `studentID = 1042 AND isRead = false`
- The result set must then be sorted in memory by `createdAt DESC`
- Both operations are O(N) / O(N log N) with no index

**EXPLAIN ANALYZE output (unindexed, approximate):**
```
Seq Scan on student_notifications  (cost=0.00..28450.00 rows=12 width=120)
  Filter: ((student_id = 1042) AND (is_read = FALSE))
  Rows Removed by Filter: 999988
Sort  (cost=12.25..12.28 rows=12 width=120)
  Sort Key: created_at DESC
```

---

### Fix: Composite Index

```sql
-- Composite index: equality on (student_id, is_read), then sort on created_at
CREATE INDEX idx_sn_student_unread_created
  ON student_notifications (student_id, is_read, created_at DESC);
```

**Why this index works:**
- PostgreSQL uses the index to jump directly to rows for `student_id = 1042`
- `is_read = false` further filters within that partition
- `created_at DESC` is already ordered in the index — eliminates the sort step entirely

**EXPLAIN ANALYZE output (after index):**
```
Index Scan using idx_sn_student_unread_created on student_notifications
  (cost=0.43..8.60 rows=12 width=120)
  Index Cond: ((student_id = 1042) AND (is_read = FALSE))
```

---

### Cost Analysis

| | Seq Scan | Index Scan |
|---|---|---|
| Rows examined | 1,000,000 | ~12 |
| Sort required | Yes (in memory) | No (index-ordered) |
| Estimated cost | 28,450 | 8.60 |
| Speed improvement | — | ~3,000× |

---

### Why "Index Everything" Is Wrong

Indexing every column creates serious problems:
- **Write amplification**: every INSERT or UPDATE must update all indexes on the table, increasing latency on `INSERT INTO student_notifications` (which already runs at high volume on fan-out)
- **Disk cost**: each index is a separate B-tree structure consuming storage proportional to table size
- **Planner confusion**: the query planner must evaluate all candidate indexes and may choose a suboptimal one
- **`is_read` alone is useless**: a standalone index on a boolean column with only 2 values has extremely low selectivity — PostgreSQL would still scan most of the table

Index only columns that are: frequently used in WHERE/JOIN, have high cardinality, and are accessed in predictable patterns.

---

### Placement Notifications in Last 7 Days

```sql
SELECT
  sn.student_id,
  n.notification_id,
  n.type,
  n.title,
  n.message,
  n.created_at
FROM student_notifications sn
JOIN notifications n ON n.notification_id = sn.notification_id
WHERE n.type = 'Placement'
  AND n.created_at >= NOW() - INTERVAL '7 days'
ORDER BY n.created_at DESC;
```

**Supporting index:**
```sql
CREATE INDEX idx_notifications_type_created
  ON notifications (type, created_at DESC);
```

---

## STAGE 4: PERFORMANCE IMPROVEMENT

### Problem

The database is overloaded because students frequently poll `GET /api/notifications` — even when nothing has changed since their last request.

---

### Solution 1: Caching with Redis

Cache the unread notification count and the first page of notifications per student.

```
Key:   notifications:student:1042:unread_count
Value: "14"
TTL:   60 seconds

Key:   notifications:student:1042:page:1
Value: <JSON of first 20 notifications>
TTL:   30 seconds
```

**Invalidation:** When a new notification is inserted for student 1042, or when they mark one as read, delete their cache keys.

**Tradeoff:** Students may see a stale count for up to TTL seconds after a write. Acceptable for most campus notifications; not acceptable for urgent system alerts. Solution: skip cache for `type = 'Placement'` and always read from DB.

---

### Solution 2: Pagination

Always enforce `LIMIT` + `OFFSET` (or cursor-based for large datasets):

```sql
-- Offset-based (simple, works well up to ~100k rows)
SELECT ... ORDER BY created_at DESC LIMIT 20 OFFSET 40;

-- Cursor-based (preferred for large tables)
SELECT ...
WHERE student_id = $1
  AND (created_at, notification_id) < ($last_created_at, $last_id)
ORDER BY created_at DESC, notification_id DESC
LIMIT 20;
```

Cursor-based pagination avoids the O(OFFSET) skip cost and remains fast at any depth.

**Tradeoff:** Cursor pagination cannot jump to arbitrary pages ("page 47"), which is acceptable for notification feeds that are consumed sequentially.

---

### Solution 3: Lazy Loading

On initial page load, return only the unread count and the 5 most recent notifications. Fetch additional pages only when the student scrolls or requests more.

**API change:** Add `limit=5` default on the initial call. Client calls next page only on user action.

**Tradeoff:** Reduces DB load at the cost of a slight delay when the user scrolls for more. For a notification feed this is the expected UX pattern.

---

### Solution 4: Read Replica Routing

Route all `SELECT` queries for notification reads to a PostgreSQL read replica. Writes (INSERT, UPDATE) still go to primary.

**Implementation:** Use PgBouncer or application-level connection routing:
```
Primary: writes only
Replica: all GET /api/notifications reads
```

**Tradeoff:** Replication lag (typically <100ms) means a student who just received a notification may not see it immediately on the first read. Mitigate by reading from primary for 2 seconds after a write event.

---

### Combined Strategy (Recommended)

1. Redis cache for unread count (TTL=60s) — cuts 90% of DB reads
2. Cursor-based pagination — ensures no query ever reads unbounded rows
3. Read replica — absorbs remaining read load
4. Lazy load on frontend — reduces requests per session

---

## STAGE 5: RELIABLE NOTIFICATION SYSTEM

### Analysis of Given Pseudocode

```
for each student:
    send_email(student)
    mark_as_sent(student)
```

**Issues identified:**

1. **Synchronous loop**: Sending 200 emails in a blocking loop takes O(N × email_latency). At 500ms per email, 200 emails = 100 seconds. The HTTP request that triggered this times out and the caller receives an error even if emails succeed.

2. **No failure isolation**: If email 87 fails (SMTP timeout), the loop crashes. Students 88–200 never receive their emails and are never marked as sent.

3. **No retry mechanism**: A transient SMTP failure permanently skips affected students with no way to recover.

4. **No idempotency**: If the process crashes midway and is restarted, students 1–86 receive duplicate emails.

5. **`mark_as_sent` called after `send_email`**: If the process crashes between send and mark, the DB state is inconsistent — email was sent but not marked, causing duplicates on retry.

---

### Redesign Using Queue + Async Processing

**Architecture:**
```
Admin API → validate → INSERT notification → enqueue job → return 201 immediately
                                                ↓
                                         RabbitMQ queue
                                                ↓
                                     Worker pool (N workers)
                                                ↓
                                  send_email + mark_delivered (atomic)
                                  retry on failure (exponential backoff)
                                  dead-letter queue after 3 attempts
```

---

### Improved Pseudocode

```
// PRODUCER (API handler — runs in milliseconds, returns immediately)
function handlePushNotification(payload):
    validate(payload)
    notificationId = db.insertNotification(payload)
    
    for each studentId in payload.targetStudentIds:
        db.insertDeliveryRecord(notificationId, studentId, status="pending")
        queue.publish("notification_jobs", {
            jobId: uuid(),
            notificationId: notificationId,
            studentId: studentId,
            attempt: 1
        })
    
    return { status: "queued", recipientCount: len(payload.targetStudentIds) }


// CONSUMER WORKER (runs as separate process, N instances)
function processJob(job):
    MAX_ATTEMPTS = 3
    BACKOFF_BASE_MS = 1000
    
    // Idempotency check: skip if already delivered
    record = db.getDeliveryRecord(job.notificationId, job.studentId)
    if record.status == "delivered":
        queue.ack(job)
        return
    
    try:
        student = db.getStudent(job.studentId)
        notification = db.getNotification(job.notificationId)
        
        send_email(student.email, notification)
        
        // Mark delivered atomically — only after confirmed send
        db.updateDeliveryRecord(job.notificationId, job.studentId,
            status="delivered",
            delivered_at=now()
        )
        
        queue.ack(job)
        log(INFO, "service", "Email delivered: student=" + job.studentId)
    
    catch EmailError as e:
        log(ERROR, "service", "Email failed attempt " + job.attempt + ": " + e.message)
        
        if job.attempt < MAX_ATTEMPTS:
            delay = BACKOFF_BASE_MS * (2 ^ (job.attempt - 1))  // 1s, 2s, 4s
            queue.requeue(job with attempt=job.attempt+1, delay=delay)
        else:
            db.updateDeliveryRecord(job.notificationId, job.studentId,
                status="failed",
                error=e.message
            )
            queue.moveToDeadLetterQueue(job)
            log(FATAL, "service", "Permanently failed after " + MAX_ATTEMPTS + " attempts: student=" + job.studentId)
        
        queue.ack(job)  // Always ack to prevent poison-pill re-queue loop


// DEAD LETTER QUEUE MONITOR (separate process)
function monitorDLQ():
    for each job in deadLetterQueue:
        alert_admin(job)
        // Optional: schedule manual retry via admin API
```

---

### Why This Design Is Reliable

- **No timeout**: API returns 201 immediately; delivery is fully async
- **Failure isolation**: each student is an independent job; one failure does not block others
- **Idempotency**: delivery record checked before every send; re-processing a job that already succeeded is a no-op
- **Retries with backoff**: transient SMTP failures are retried 3 times with exponential delay
- **Dead letter queue**: permanently failed jobs are preserved for manual inspection and retry
- **Observability**: every state transition is logged with `Log()`; delivery status queryable from DB

---

## STAGE 6: PRIORITY NOTIFICATIONS

### Implementation

See: `services/notificationService.js`

### Priority Formula

```
Priority = typeWeight + recencyScore

typeWeight:
  Placement = 30
  Result    = 20
  Event     = 10

recencyScore = ((createdAt_ms - minTime_ms) / (maxTime_ms - minTime_ms)) * 10
               normalized 0-10, most recent notification scores 10
```

### Algorithm: Min-Heap (Top-K Selection)

A min-heap of size K=10 processes all N notifications in **O(N log K)** time using O(K) space.

For each notification:
1. Compute priority score
2. If heap has fewer than 10 items → push
3. If heap has 10 items and priority > heap minimum → pop minimum, push new item
4. Otherwise → discard

At the end, the heap contains the top 10 highest-priority notifications.

### Maintaining Top 10 with Streaming Data

For a live stream of incoming notifications:

1. Keep the same min-heap of size K=10 in memory
2. For each new notification arriving via the stream:
   - Compute its priority score (using current `now` and current known time range)
   - Call `streamInsert(heap, notification, K, minTime, maxTime)`
   - This is O(log K) = O(log 10) ≈ O(1) — constant time per event
3. The heap always reflects the current top-10 without reprocessing all historical data
4. Periodically (e.g., every 60 seconds), re-normalize recency scores across all items in the heap since `now` changes continuously

**Time complexity:** O(log K) per stream event, O(K) space — optimal for unbounded streams.

### Example Output

```json
{
  "topNotifications": [
    {
      "priority": 39.9983,
      "notification": {
        "notificationId": 77,
        "type": "Placement",
        "title": "Amazon Campus Drive",
        "createdAt": "2025-06-01T11:59:00Z"
      }
    },
    {
      "priority": 38.4210,
      "notification": {
        "notificationId": 45,
        "type": "Placement",
        "title": "Infosys Drive",
        "createdAt": "2025-06-01T09:30:00Z"
      }
    },
    {
      "priority": 27.3100,
      "notification": {
        "notificationId": 91,
        "type": "Result",
        "title": "Semester 6 Results Published",
        "createdAt": "2025-06-01T10:00:00Z"
      }
    }
  ]
}
```