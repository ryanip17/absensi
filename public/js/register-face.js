/**
 * register-face.js — standalone face registration page (for logged-in users)
 * Auto-captures when confidence >= AUTO_THRESHOLD for AUTO_HOLD_FRAMES consecutive frames.
 */

const token = localStorage.getItem('token');
if (!token) { window.location.href = '/'; }

const AUTO_THRESHOLD   = 0.85;
const AUTO_HOLD_FRAMES = 10;   // 10 × 200ms = 2 seconds

let stream         = null;
let detectionLoop  = null;
let lastDescriptor = null;
let stableFrames   = 0;
let capturing      = false;

const alertEl    = document.getElementById('alert');
const videoEl    = document.getElementById('video');
const overlayEl  = document.getElementById('overlay');
const statusEl   = document.getElementById('faceStatus');
const captureBtn = document.getElementById('captureBtn');

function showAlert(msg, type = 'error') {
  alertEl.textContent = msg;
  alertEl.className   = `alert alert-${type}`;
}
function setStatus(msg, type = '') {
  statusEl.textContent = msg;
  statusEl.className   = `face-status${type ? ' status-' + type : ''}`;
}

(async () => {
  setStatus('Loading face recognition models…');
  try {
    await loadModels();
    setStatus('Starting camera…');
    stream = await startCamera(videoEl);
    setStatus('Posisikan wajah ke kamera — akan otomatis tersimpan');
    startLoop();
  } catch (err) {
    setStatus(`Error: ${err.message}`, 'error');
    showAlert(`Could not start camera: ${err.message}`);
  }
})();

function startLoop() {
  if (detectionLoop) clearInterval(detectionLoop);

  detectionLoop = setInterval(async () => {
    if (videoEl.paused || videoEl.ended || capturing) return;

    const result = await detectFace(videoEl);
    drawDetection(overlayEl, videoEl, result);

    if (result && result.detection.score >= AUTO_THRESHOLD) {
      lastDescriptor = result.descriptor;
      stableFrames++;
      captureBtn.disabled = false;

      const remaining = AUTO_HOLD_FRAMES - stableFrames;
      if (remaining > 0) {
        const secs = ((remaining * 200) / 1000).toFixed(1);
        setStatus(`Wajah terdeteksi ${(result.detection.score * 100).toFixed(0)}% — menyimpan dalam ${secs}s…`, 'ok');
      } else {
        clearInterval(detectionLoop);
        saveFace(lastDescriptor);
      }
    } else {
      stableFrames = 0;
      captureBtn.disabled = true;
      if (result) {
        setStatus(`Confidence terlalu rendah (${(result.detection.score * 100).toFixed(0)}%) — coba lebih dekat / cahaya lebih terang`, 'warning');
      } else {
        setStatus('Tidak ada wajah terdeteksi — hadapkan wajah ke kamera', 'warning');
      }
    }
  }, 200);
}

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
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ descriptor: descriptorToArray(descriptor) })
    });
    const data = await res.json();

    if (!res.ok) {
      showAlert(data.error || 'Failed to save face profile.');
      capturing = false;
      captureBtn.disabled    = false;
      captureBtn.textContent = 'Capture & Save Face';
      stream = await startCamera(videoEl);
      stableFrames = 0;
      startLoop();
      return;
    }

    setStatus('Wajah berhasil disimpan!', 'ok');
    showAlert('Face profile saved! Redirecting…', 'success');
    setTimeout(() => { window.location.href = '/dashboard.html'; }, 1500);
  } catch {
    showAlert('Network error — is the server running?');
    capturing = false;
  }
}

// Manual fallback
captureBtn.addEventListener('click', () => {
  if (!lastDescriptor || capturing) return;
  clearInterval(detectionLoop);
  saveFace(lastDescriptor);
});
