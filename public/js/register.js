/**
 * register.js — handles user registration (step 1) and face capture (step 2)
 * Auto-captures when confidence >= AUTO_THRESHOLD for AUTO_HOLD_FRAMES consecutive frames.
 */

const AUTO_THRESHOLD  = 0.85;   // minimum confidence to collect sample
const SAMPLES_NEEDED  = 5;      // number of samples to average for better accuracy

// ── State ─────────────────────────────────────────────────────────────────────
let stream          = null;
let detectionLoop   = null;
let lastDescriptor  = null;
let authToken       = null;
let collectedSamples = [];      // array of descriptors collected
let capturing       = false;    // prevent double-capture

// ── DOM references ─────────────────────────────────────────────────────────────
const alertEl     = document.getElementById('alert');
const step1El     = document.getElementById('step1');
const step2El     = document.getElementById('step2');
const videoEl     = document.getElementById('video');
const overlayEl   = document.getElementById('overlay');
const statusEl    = document.getElementById('faceStatus');
const captureBtn  = document.getElementById('captureBtn');
const skipBtn     = document.getElementById('skipBtn');
const registerBtn = document.getElementById('registerBtn');

// ── Helpers ───────────────────────────────────────────────────────────────────
function showAlert(msg, type = 'error') {
  alertEl.textContent = msg;
  alertEl.className   = `alert alert-${type}`;
}
function hideAlert() { alertEl.className = 'alert hidden'; }

function setStatus(msg, type = '') {
  statusEl.textContent = msg;
  statusEl.className   = `face-status${type ? ' status-' + type : ''}`;
}

// ── Step 1: Account registration ──────────────────────────────────────────────
document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  hideAlert();
  registerBtn.disabled    = true;
  registerBtn.textContent = 'Creating account…';

  const name     = document.getElementById('name').value.trim();
  const email    = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;

  if (!name || !email || !password) {
    showAlert('All fields are required.');
    registerBtn.disabled    = false;
    registerBtn.textContent = 'Create Account';
    return;
  }

  try {
    const res  = await fetch('/api/auth/register', {
      method  : 'POST',
      headers : { 'Content-Type': 'application/json' },
      body    : JSON.stringify({ name, email, password })
    });
    const data = await res.json();

    if (!res.ok) {
      showAlert(data.error || 'Registration failed.');
      return;
    }

    authToken = data.token;
    localStorage.setItem('token', authToken);
    localStorage.setItem('user', JSON.stringify(data.user));

    step1El.classList.add('hidden');
    step2El.classList.remove('hidden');
    hideAlert();
    initFaceCapture();
  } catch {
    showAlert('Network error — is the server running?');
  } finally {
    registerBtn.disabled    = false;
    registerBtn.textContent = 'Create Account';
  }
});

// ── Step 2: Face capture ──────────────────────────────────────────────────────
async function initFaceCapture() {
  setStatus('Loading face recognition models…');
  try {
    await loadModels();
    setStatus('Starting camera…');
    stream = await startCamera(videoEl);
    setStatus('Posisikan wajah ke kamera — akan otomatis tersimpan');
    startDetectionLoop();
  } catch (err) {
    setStatus(`Error: ${err.message}`, 'error');
    showAlert(`Camera / model error: ${err.message}`);
  }
}

function startDetectionLoop() {
  if (detectionLoop) clearInterval(detectionLoop);

  detectionLoop = setInterval(async () => {
    if (videoEl.paused || videoEl.ended || capturing) return;

    const result = await detectFace(videoEl);
    drawDetection(overlayEl, videoEl, result);

    if (result && result.detection.score >= AUTO_THRESHOLD) {
      lastDescriptor = result.descriptor;
      collectedSamples.push(Array.from(result.descriptor));
      captureBtn.disabled = false;

      const remaining = SAMPLES_NEEDED - collectedSamples.length;
      if (remaining > 0) {
        setStatus(`Mengumpulkan sampel wajah… ${collectedSamples.length}/${SAMPLES_NEEDED} (${(result.detection.score * 100).toFixed(0)}%)`, 'ok');
      } else {
        clearInterval(detectionLoop);
        saveFace(averageDescriptors(collectedSamples));
      }
    } else {
      // Reset jika wajah hilang atau confidence rendah
      collectedSamples = [];
      captureBtn.disabled = true;

      if (result) {
        setStatus(`Confidence terlalu rendah (${(result.detection.score * 100).toFixed(0)}%) — coba lebih dekat / cahaya lebih terang`, 'warning');
      } else {
        setStatus('Tidak ada wajah terdeteksi — hadapkan wajah ke kamera', 'warning');
      }
    }
  }, 200);
}

// ── Save face (shared by auto & manual capture) ───────────────────────────────
async function saveFace(descriptor) {
  if (capturing) return;
  capturing = true;

  clearInterval(detectionLoop);
  stopCamera(stream);
  setStatus('Menyimpan wajah…', 'ok');
  captureBtn.disabled    = true;
  captureBtn.textContent = 'Saving…';

  try {
    const res  = await fetch('/api/register-face', {
      method  : 'POST',
      headers : {
        'Content-Type' : 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ descriptor: descriptorToArray(descriptor) })
    });
    const data = await res.json();

    if (!res.ok) {
      showAlert(data.error || 'Failed to save face profile.');
      capturing = false;
      captureBtn.disabled    = false;
      captureBtn.textContent = 'Capture & Save Face';
      // Restart loop
      stream = await startCamera(videoEl);
      stableFrames = 0;
      startDetectionLoop();
      return;
    }

    setStatus('Wajah berhasil disimpan!', 'ok');
    showAlert('Face profile saved successfully! Redirecting…', 'success');
    setTimeout(() => { window.location.href = '/dashboard.html'; }, 1500);
  } catch {
    showAlert('Network error — is the server running?');
    capturing = false;
  }
}

// ── Average multiple descriptors for better accuracy ─────────────────────────
function averageDescriptors(samples) {
  const avg = new Array(128).fill(0);
  for (const desc of samples) {
    for (let i = 0; i < 128; i++) avg[i] += desc[i];
  }
  return avg.map(v => v / samples.length);
}

// Manual capture button (backup)
captureBtn.addEventListener('click', () => {
  if (!lastDescriptor || capturing) return;
  clearInterval(detectionLoop);
  const desc = collectedSamples.length > 0
    ? averageDescriptors(collectedSamples)
    : Array.from(lastDescriptor);
  saveFace(desc);
});

skipBtn.addEventListener('click', () => {
  clearInterval(detectionLoop);
  stopCamera(stream);
  window.location.href = '/dashboard.html';
});
