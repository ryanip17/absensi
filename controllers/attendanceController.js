const db = require('../config/database');

// POST /api/attendance  (public — face recognition is the authenticator)
exports.markAttendance = async (req, res) => {
  const { userId, type } = req.body;

  if (!userId || !type || !['check-in', 'check-out'].includes(type)) {
    return res.status(400).json({
      error: 'userId and type ("check-in" | "check-out") are required'
    });
  }

  try {
    // Verify user exists
    const [users] = await db.query(
      'SELECT id, name FROM users WHERE id = ?', [userId]
    );
    if (users.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (type === 'check-in') {
      // Prevent duplicate check-in (no check-out between last check-in today)
      const [lastCheckin] = await db.query(
        `SELECT id FROM attendance_logs
         WHERE user_id = ? AND type = 'check-in' AND DATE(timestamp) = CURDATE()
         ORDER BY timestamp DESC LIMIT 1`,
        [userId]
      );

      if (lastCheckin.length > 0) {
        const [checkoutAfter] = await db.query(
          `SELECT id FROM attendance_logs
           WHERE user_id = ? AND type = 'check-out'
             AND timestamp > (SELECT timestamp FROM attendance_logs WHERE id = ?)
           LIMIT 1`,
          [userId, lastCheckin[0].id]
        );

        if (checkoutAfter.length === 0) {
          return res.status(409).json({
            error: 'Already checked in. Please check out first.'
          });
        }
      }
    }

    if (type === 'check-out') {
      // Must have a preceding check-in today
      const [lastCheckin] = await db.query(
        `SELECT id FROM attendance_logs
         WHERE user_id = ? AND type = 'check-in' AND DATE(timestamp) = CURDATE()
         ORDER BY timestamp DESC LIMIT 1`,
        [userId]
      );

      if (lastCheckin.length === 0) {
        return res.status(409).json({
          error: 'No active check-in found for today. Please check in first.'
        });
      }
    }

    const [result] = await db.query(
      'INSERT INTO attendance_logs (user_id, type) VALUES (?, ?)',
      [userId, type]
    );

    const [log] = await db.query(
      'SELECT * FROM attendance_logs WHERE id = ?', [result.insertId]
    );

    res.status(201).json({
      message : `${type === 'check-in' ? 'Check-in' : 'Check-out'} recorded`,
      log     : log[0],
      user    : users[0]
    });
  } catch (err) {
    console.error('[attendanceController.markAttendance]', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// GET /api/attendance  (protected)
exports.getAttendance = async (req, res) => {
  try {
    const { userId, date, limit = 50, offset = 0 } = req.query;

    let query  = `SELECT al.id, al.user_id, al.type, al.timestamp, u.name, u.email
                  FROM attendance_logs al
                  JOIN users u ON al.user_id = u.id
                  WHERE 1=1`;
    const params = [];

    // Non-admin users can only see their own logs
    if (req.user.role !== 'admin') {
      query += ' AND al.user_id = ?';
      params.push(req.user.id);
    } else if (userId) {
      query += ' AND al.user_id = ?';
      params.push(userId);
    }

    if (date) {
      query += ' AND DATE(al.timestamp) = ?';
      params.push(date);
    }

    query += ' ORDER BY al.timestamp DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit, 10), parseInt(offset, 10));

    const [logs] = await db.query(query, params);
    res.json({ logs });
  } catch (err) {
    console.error('[attendanceController.getAttendance]', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// GET /api/attendance/today  (protected)
exports.getTodayAttendance = async (req, res) => {
  try {
    let query  = `SELECT al.id, al.user_id, al.type, al.timestamp, u.name, u.email
                  FROM attendance_logs al
                  JOIN users u ON al.user_id = u.id
                  WHERE DATE(al.timestamp) = CURDATE()`;
    const params = [];

    if (req.user.role !== 'admin') {
      query += ' AND al.user_id = ?';
      params.push(req.user.id);
    }

    query += ' ORDER BY al.timestamp DESC';

    const [logs] = await db.query(query, params);
    res.json({ logs });
  } catch (err) {
    console.error('[attendanceController.getTodayAttendance]', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// GET /api/attendance/user/:id  (protected)
exports.getUserAttendance = async (req, res) => {
  const targetId = parseInt(req.params.id, 10);

  // Non-admin can only fetch their own
  if (req.user.role !== 'admin' && req.user.id !== targetId) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const { limit = 30, offset = 0 } = req.query;

    const [logs] = await db.query(
      `SELECT al.id, al.type, al.timestamp, u.name
       FROM attendance_logs al
       JOIN users u ON al.user_id = u.id
       WHERE al.user_id = ?
       ORDER BY al.timestamp DESC
       LIMIT ? OFFSET ?`,
      [targetId, parseInt(limit, 10), parseInt(offset, 10)]
    );

    res.json({ logs });
  } catch (err) {
    console.error('[attendanceController.getUserAttendance]', err);
    res.status(500).json({ error: 'Server error' });
  }
};
