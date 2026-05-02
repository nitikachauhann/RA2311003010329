
# 🚀 Backend System - Modular Evaluation Project

## 📌 Overview
This project is a modular backend system built for evaluation purposes.  
It demonstrates scalable backend architecture with separated services for scheduling, notifications, logging, and system design documentation.

The system integrates:
- Task scheduling using **0/1 Knapsack optimization**
- Notification ranking using **Min Heap + priority scoring**
- Centralized logging middleware
- API-based data fetching and processing

---

## 🏗️ Project Structure

```

project-root/
│
├── config/
├── middleware/
│   ├── auth.js
│   ├── requestLogger.js
│   └── logger.js
│
├── controllers/
│   ├── scheduleController.js
│   ├── notificationController.js
│   └── logController.js
│
├── routes/
│   ├── scheduleRoutes.js
│   ├── notificationRoutes.js
│   └── logRoutes.js
│
├── services/
│   ├── db.js
│   ├── logService.js
│   ├── depotService.js
│   └── notificationService.js
│
├── vehicle_maintence_scheduler/
│   └── depotService.js (Knapsack Scheduler Logic)
│
├── notification_app_be/
│   └── notificationService.js (Heap + Priority Engine)
│
├── scripts/
├── utils/
├── notification_system_design.md
├── server.js
└── .gitignore

```

---

## ⚙️ Features

### 🔹 1. Vehicle Maintenance Scheduler
- Implements **0/1 Knapsack Dynamic Programming**
- Optimizes task selection based on:
  - Impact (value)
  - Duration (weight)
  - Mechanic available hours (capacity)
- Returns:
  - Selected tasks
  - Total impact
  - Total duration

---

### 🔹 2. Notification System
- Implements **Min Heap (Top-K algorithm)**
- Priority formula:
```

Priority = Type Weight + Recency Score

```
- Supports:
- Placement notifications (high priority)
- Result notifications (medium priority)
- Event notifications (low priority)

---

### 🔹 3. Logging Middleware
- Centralized logging system
- Captures:
- Service logs
- API calls
- Errors and warnings
- Helps debugging and traceability

---

## 🧠 System Design Document
Detailed design is available in:

```

notification_system_design.md

````

It includes:
- Architecture overview
- Algorithm design
- Priority scoring logic
- System flow explanation

---

## 🔧 Tech Stack
- Node.js
- Express.js
- Axios
- JavaScript (ES6)
- Data Structures: Heap, Dynamic Programming

---

## 🚀 How to Run

### 1. Install dependencies
```bash
npm install
````

### 2. Set environment variables

Create a `.env` file:

```
ACCESS_TOKEN=your_token_here
```

### 3. Start server

```bash
node server.js
```

---

## 📡 API Endpoints

### Schedule

```
GET /api/schedule
```

### Notifications

```
GET /api/notifications/top
```

### Logs

```
GET /api/logs
POST /api/logs
```

---

## 📊 Key Algorithms Used

* **0/1 Knapsack Algorithm** → Task optimization
* **Min Heap (Priority Queue)** → Top-K notifications
* **Recency Normalization** → Time-based ranking

---
