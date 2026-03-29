const express              = require('express');
const router               = express.Router();
const attendanceController = require('../controllers/attendanceController');
const authenticate         = require('../middleware/auth');

// POST /api/attendance       — public (face recognition result authorises the action)
router.post('/attendance',        attendanceController.markAttendance);

// GET  /api/attendance        — protected (admin / personal logs)
router.get('/attendance',         authenticate, attendanceController.getAttendance);

// GET  /api/attendance/today  — protected
router.get('/attendance/today',   authenticate, attendanceController.getTodayAttendance);

// GET  /api/attendance/user/:id — protected
router.get('/attendance/user/:id', authenticate, attendanceController.getUserAttendance);

module.exports = router;
