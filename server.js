require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const path       = require('path');
const rateLimit  = require('express-rate-limit');

const authRoutes       = require('./routes/auth');
const faceRoutes       = require('./routes/faces');
const attendanceRoutes = require('./routes/attendance');

const app  = express();
const PORT = process.env.PORT || 3000;

// Trust Railway/proxy X-Forwarded-For headers
app.set('trust proxy', 1);

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Rate-limit all /api routes
const apiLimiter = rateLimit({
  windowMs : 15 * 60 * 1000, // 15 minutes
  max      : 200,
  standardHeaders: true,
  legacyHeaders  : false,
  message  : { error: 'Too many requests, please try again later.' }
});
app.use('/api/', apiLimiter);

// ── API Routes ────────────────────────────────────────────────────────────────
app.use('/api/auth',       authRoutes);
app.use('/api',            faceRoutes);
app.use('/api',            attendanceRoutes);

// ── Catch-all: serve SPA ──────────────────────────────────────────────────────
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('[ERROR]', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`✔  Server listening at http://localhost:${PORT}`);
});
