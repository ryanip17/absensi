/**
 * attendance.js — live face recognition + attendance marking
 */

// Update nav auth link
const storedUser = localStorage.getItem('user');
const authLink   = document.getElementById('authLink');
if (storedUser) {
  authLink.textContent = 'Dashboard';
  authLink.href        = '/dashboard.html';
}

// ── State ─────────────────────────────────────────────────────────────────────
let stream         = null;
let detectionLoop  = null;
let lastDescriptor = null;
let attendanceType = 'check-in';    // 'check-in' | 'check-out'

// ── DOM ───────────────────────────────────────────────────────────────────────
const alertEl     = document.getElementById('alert');
const videoEl     = document.getElementById('video');
const overlayEl   = document.getElementById('overlay');
const statusEl    = document.getElementById('faceStatus');
const markBtn     = document.getElementById('markBtn');
const resultCard  = document.getElementById('resultCard');
const resultIcon  = document.getElementById('resultIcon');
const resultTitle = document.getElementById('resultTitle');
const resultBody  = document.getElementById('resultBody');
const btnCheckIn  = document.getElementById('btnCheckIn');
const btnCheckOut = document.getElementById('btnCheckOut');

// ── Type toggle ───────────────────────────────────────────────────────────────
btnCheckIn.addEventListener('click', () => {
  attendanceType = 'check-in';
  btnCheckIn.classList.add('active-type');
  btnCheckOut.classList.remove('active-type');
  btnCheckIn.className  = 'btn btn-primary active-type';
  btnCheckOut.className = 'btn btn-outline';
});
btnCheckOut.addEventListener('click', () => {
  attendanceType = 'check-out';
  btnCheckOut.classList.add('active-type');
  btnCheckIn.classList.remove('active-type');
  btnCheckOut.className = 'btn btn-primary active-type';
  btnCheckIn.className  = 'btn btn-outline';
});

// ── Helpers ───────────────────────────────────────────────────────────────────
function showAlert(msg, type = 'error') {
  alertEl.textContent = msg;
  alertEl.className   = `alert alert-${type}`;
}
function setStatus(msg, type = '') {
  statusEl.textContent = msg;
  statusEl.className   = `face-status${type ? ' status-' + type : ''}`;
}
function showResult(success, title, body) {
  resultIcon.textContent  = success ? '✅' : '❌';
  resultTitle.textContent = title;
  resultBody.textContent  = body;
  resultCard.classList.remove('hidden');
  document.querySelector('.camera-card').classList.add('hidden');
}
function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ── Init ──────────────────────────────────────────────────────────────────────
(async () => {
  setStatus('Loading face recognition models…');
  try {
    await loadModels();
    setStatus('Starting camera…');
    stream = await startCamera(videoEl);
    setStatus('Look at the camera to detect your face');

    detectionLoop = setInterval(async () => {
      if (videoEl.paused || videoEl.ended) return;
      const result = await detectFace(videoEl);
      drawDetection(overlayEl, videoEl, result);

      if (result) {
        lastDescriptor  = result.descriptor;
        markBtn.disabled = false;
        setStatus(`Face detected — click Mark Attendance`, 'ok');
      } else {
        lastDescriptor   = null;
        markBtn.disabled = true;
        setStatus('No face detected — move closer or improve lighting', 'warning');
      }
    }, 200);
  } catch (err) {
    setStatus(`Error: ${err.message}`, 'error');
    showAlert(`Camera error: ${err.message}`);
  }
})();

// ── Mark attendance ───────────────────────────────────────────────────────────
markBtn.addEventListener('click', async () => {
  if (!lastDescriptor) return;

  markBtn.disabled    = true;
  markBtn.textContent = 'Recognising…';
  clearInterval(detectionLoop);
  stopCamera(stream);

  try {
    // Step 1: Recognise face
    const recRes  = await fetch('/api/recognize-face', {
      method  : 'POST',
      headers : { 'Content-Type': 'application/json' },
      body    : JSON.stringify({ descriptor: descriptorToArray(lastDescriptor) })
    });
    const recData = await recRes.json();

    if (!recRes.ok) {
      showAlert(recData.error || 'Recognition request failed.');
      restoreBtn();
      return;
    }

    if (!recData.recognized) {
      showResult(
        false,
        'Face Not Recognised',
        `Distance: ${recData.distance} (threshold: ${recData.threshold}). ` +
        'Please register your face first or try again in better lighting.'
      );
      return;
    }

    // Step 2: Mark attendance
    const attRes  = await fetch('/api/attendance', {
      method  : 'POST',
      headers : { 'Content-Type': 'application/json' },
      body    : JSON.stringify({ userId: recData.user.id, type: attendanceType })
    });
    const attData = await attRes.json();

    if (!attRes.ok) {
      showResult(false, 'Attendance Error', attData.error || 'Could not record attendance.');
      return;
    }

    const typeLabel = attendanceType === 'check-in' ? 'Check-In' : 'Check-Out';
    const time      = formatTime(attData.log.timestamp);
    showResult(
      true,
      `${typeLabel} Successful`,
      `Welcome, ${recData.user.name}! Recorded at ${time}.`
    );
  } catch {
    showAlert('Network error — is the server running?');
    restoreBtn();
  }
});

function restoreBtn() {
  markBtn.disabled    = false;
  markBtn.textContent = 'Mark Attendance';
  stream = startCamera(videoEl).then(s => {
    stream = s;
    detectionLoop = setInterval(async () => {
      const result = await detectFace(videoEl);
      drawDetection(overlayEl, videoEl, result);
      if (result) {
        lastDescriptor = result.descriptor;
        markBtn.disabled = false;
        setStatus('Face detected — click Mark Attendance', 'ok');
      } else {
        lastDescriptor   = null;
        markBtn.disabled = true;
        setStatus('No face detected', 'warning');
      }
    }, 200);
  });
}
