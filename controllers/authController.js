const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const db     = require('../config/database');

const JWT_SECRET  = process.env.JWT_SECRET  || 'change_this_secret';
const JWT_EXPIRES = process.env.JWT_EXPIRES || '24h';

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );
}

// POST /api/auth/register
exports.register = async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'name, email and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  try {
    const [existing] = await db.query(
      'SELECT id FROM users WHERE email = ?', [email]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
      [name, email, hash]
    );

    const user = { id: result.insertId, name, email, role: 'user' };
    res.status(201).json({
      message : 'User registered successfully',
      token   : signToken(user),
      user    : { id: user.id, name, email, role: user.role }
    });
  } catch (err) {
    console.error('[authController.register]', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// POST /api/auth/login
exports.login = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  try {
    const [rows] = await db.query(
      'SELECT id, name, email, password, role FROM users WHERE email = ?', [email]
    );
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user    = rows[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    res.json({
      message : 'Login successful',
      token   : signToken(user),
      user    : { id: user.id, name: user.name, email: user.email, role: user.role }
    });
  } catch (err) {
    console.error('[authController.login]', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// GET /api/auth/me  (protected)
exports.getMe = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT id, name, email, role, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const [faceRows] = await db.query(
      'SELECT id FROM face_descriptors WHERE user_id = ?', [req.user.id]
    );

    res.json({
      user           : rows[0],
      hasFaceProfile : faceRows.length > 0
    });
  } catch (err) {
    console.error('[authController.getMe]', err);
    res.status(500).json({ error: 'Server error' });
  }
};
