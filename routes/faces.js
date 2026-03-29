const express        = require('express');
const router         = express.Router();
const faceController = require('../controllers/faceController');
const authenticate   = require('../middleware/auth');

// POST /api/register-face  — requires login (stores descriptor for the logged-in user)
router.post('/register-face',  authenticate, faceController.registerFace);

// POST /api/recognize-face  — public (used during attendance to identify the person)
router.post('/recognize-face', faceController.recognizeFace);

module.exports = router;
