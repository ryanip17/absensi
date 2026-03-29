# Face Recognition Attendance System

A full-stack web attendance system that uses **face-api.js** for real-time face recognition, **Node.js/Express** for the backend API, and **MySQL** for data storage.

---

## Folder Structure

```
absensi/
├── config/
│   └── database.js          MySQL connection pool
├── controllers/
│   ├── authController.js    Register / login / profile
│   ├── faceController.js    Register & recognise faces
│   └── attendanceController.js  Mark & query attendance
├── database/
│   └── schema.sql           SQL to create tables + seed admin
├── middleware/
│   └── auth.js              JWT Bearer token guard
├── public/                  Static frontend (served by Express)
│   ├── css/style.css
│   ├── js/
│   │   ├── faceUtils.js     Shared face-api.js helpers
│   │   ├── register.js      New-user registration + face capture
│   │   ├── register-face.js Standalone face update page
│   │   ├── attendance.js    Live face recognition + attendance
│   │   └── dashboard.js     Logs dashboard
│   ├── models/              face-api.js model weights (see below)
│   ├── index.html           Login
│   ├── register.html        New account + face setup
│   ├── register-face.html   Update face profile
│   ├── attendance.html      Mark attendance
│   └── dashboard.html       View logs
├── routes/
│   ├── auth.js
│   ├── faces.js
│   └── attendance.js
├── .env                     Environment variables
├── package.json
└── server.js                Entry point
```

---

## Prerequisites

| Tool    | Version  |
|---------|----------|
| Node.js | 18+      |
| npm     | 9+       |
| MySQL   | 5.7+ / 8 |
| XAMPP   | optional (for MySQL only) |

---

## 1 — Database Setup

Start MySQL (via XAMPP or standalone), then run the schema:

```bash
mysql -u root -p < database/schema.sql
```

This creates the `attendance_db` database and all tables, plus a default admin:

| Email               | Password   |
|---------------------|------------|
| admin@example.com   | `password` |

> **Important:** Change the admin password after first login.

---

## 2 — Download face-api.js Models

face-api.js requires pre-trained weight files served locally.
Download them and place them in `public/models/`:

```bash
# Create the directory
mkdir -p public/models

# Download using curl (or copy manually from the links below)
cd public/models

curl -LO https://github.com/justadudewhohacks/face-api.js/raw/master/weights/tiny_face_detector_model-weights_manifest.json
curl -LO https://github.com/justadudewhohacks/face-api.js/raw/master/weights/tiny_face_detector_model-shard1
curl -LO https://github.com/justadudewhohacks/face-api.js/raw/master/weights/face_landmark_68_model-weights_manifest.json
curl -LO https://github.com/justadudewhohacks/face-api.js/raw/master/weights/face_landmark_68_model-shard1
curl -LO https://github.com/justadudewhohacks/face-api.js/raw/master/weights/face_recognition_model-weights_manifest.json
curl -LO https://github.com/justadudewhohacks/face-api.js/raw/master/weights/face_recognition_model-shard1
curl -LO https://github.com/justadudewhohacks/face-api.js/raw/master/weights/face_recognition_model-shard2
```

Required files in `public/models/`:
- `tiny_face_detector_model-weights_manifest.json` + shard1
- `face_landmark_68_model-weights_manifest.json` + shard1
- `face_recognition_model-weights_manifest.json` + shard1 + shard2

---

## 3 — Configure Environment

Edit `.env` with your database credentials:

```env
PORT=3000

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=           # leave blank if no password (XAMPP default)
DB_NAME=attendance_db

JWT_SECRET=replace_with_a_long_random_string
JWT_EXPIRES=24h

FACE_THRESHOLD=0.5  # lower = stricter (0.4–0.6 recommended)
```

---

## 4 — Install & Run

```bash
# From the project root (c:\xampp\htdocs\absensi)
npm install

# Development (auto-restart on save)
npm run dev

# Production
npm start
```

Open your browser at **http://localhost:3000**

---

## API Reference

### Auth

| Method | Endpoint            | Auth     | Body / Notes                        |
|--------|---------------------|----------|-------------------------------------|
| POST   | `/api/auth/register`| —        | `{ name, email, password }`         |
| POST   | `/api/auth/login`   | —        | `{ email, password }` → JWT token   |
| GET    | `/api/auth/me`      | Bearer   | Returns current user + face status  |

### Face

| Method | Endpoint               | Auth   | Body                                |
|--------|------------------------|--------|-------------------------------------|
| POST   | `/api/register-face`   | Bearer | `{ descriptor: number[128] }`       |
| POST   | `/api/recognize-face`  | —      | `{ descriptor: number[128] }` → `{ recognized, user, distance }` |

### Attendance

| Method | Endpoint                    | Auth   | Body / Query                        |
|--------|-----------------------------|--------|-------------------------------------|
| POST   | `/api/attendance`           | —      | `{ userId, type: "check-in"|"check-out" }` |
| GET    | `/api/attendance`           | Bearer | `?userId=&date=YYYY-MM-DD&limit=&offset=`  |
| GET    | `/api/attendance/today`     | Bearer | —                                   |
| GET    | `/api/attendance/user/:id`  | Bearer | `?limit=&offset=`                   |

---

## User Flow

```
Register account  →  Register face  →  Attendance page (daily use)
     ↓                    ↓                    ↓
 POST /register    POST /register-face   POST /recognize-face
                                         POST /attendance
```

1. **Register** (`/register.html`) — create account and capture face in one flow.
2. **Attendance** (`/attendance.html`) — open camera, face is recognised automatically, click **Mark Attendance**.
3. **Dashboard** (`/dashboard.html`) — view your logs with date filtering.

---

## Face Recognition Logic

- Face descriptor = 128-dimensional Float32Array produced by `faceRecognitionNet`.
- Distance metric = **Euclidean distance** between two descriptors.
- Match threshold = **0.5** (configurable via `FACE_THRESHOLD` in `.env`).
  - `distance < threshold` → **recognised**
  - `distance ≥ threshold` → **not recognised**

---

## Security Notes

- Passwords are hashed with **bcrypt** (cost factor 10).
- API endpoints are protected with **JWT Bearer tokens** (24 h expiry).
- Sensitive routes are rate-limited (200 req / 15 min).
- Change `JWT_SECRET` and admin password before deploying.
- Use HTTPS in production (the webcam API requires a secure context).
