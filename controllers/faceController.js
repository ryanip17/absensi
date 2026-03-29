const db = require('../config/database');

const THRESHOLD = () => parseFloat(process.env.FACE_THRESHOLD) || 0.5;

/**
 * Euclidean distance between two equal-length arrays.
 * face-api.js descriptors are Float32Array of length 128.
 */
function euclideanDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += (a[i] - b[i]) ** 2;
  }
  return Math.sqrt(sum);
}

// POST /api/register-face  (protected)
exports.registerFace = async (req, res) => {
  const { descriptor } = req.body;
  const userId = req.user.id;

  if (!descriptor || !Array.isArray(descriptor) || descriptor.length !== 128) {
    return res.status(400).json({
      error: 'descriptor must be a Float32Array of length 128 serialised as a JSON array'
    });
  }

  try {
    // Upsert: one descriptor per user
    await db.query(
      `INSERT INTO face_descriptors (user_id, descriptor)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE descriptor = VALUES(descriptor), created_at = NOW()`,
      [userId, JSON.stringify(descriptor)]
    );

    res.json({ message: 'Face profile saved successfully' });
  } catch (err) {
    console.error('[faceController.registerFace]', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// POST /api/recognize-face  (public)
exports.recognizeFace = async (req, res) => {
  const { descriptor } = req.body;
  const threshold = THRESHOLD();

  if (!descriptor || !Array.isArray(descriptor) || descriptor.length !== 128) {
    return res.status(400).json({
      error: 'descriptor must be a Float32Array of length 128 serialised as a JSON array'
    });
  }

  try {
    const [rows] = await db.query(
      `SELECT fd.user_id, fd.descriptor, u.name, u.email
       FROM face_descriptors fd
       JOIN users u ON fd.user_id = u.id`
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'No registered face profiles found' });
    }

    let bestMatch    = null;
    let bestDistance = Infinity;

    for (const row of rows) {
      // mysql2 may auto-parse JSON columns; handle both string and array
      const stored   = Array.isArray(row.descriptor)
        ? row.descriptor
        : JSON.parse(row.descriptor);
      const distance = euclideanDistance(descriptor, stored);

      if (distance < bestDistance) {
        bestDistance = distance;
        bestMatch    = row;
      }
    }

    if (bestDistance <= threshold) {
      return res.json({
        recognized : true,
        distance   : +bestDistance.toFixed(4),
        threshold,
        user       : {
          id    : bestMatch.user_id,
          name  : bestMatch.name,
          email : bestMatch.email
        }
      });
    }

    res.json({
      recognized : false,
      distance   : +bestDistance.toFixed(4),
      threshold,
      message    : 'Face not recognized'
    });
  } catch (err) {
    console.error('[faceController.recognizeFace]', err);
    res.status(500).json({ error: 'Server error' });
  }
};
