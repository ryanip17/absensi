/**
 * dashboard.js — attendance logs dashboard
 */

// ── Auth guard ────────────────────────────────────────────────────────────────
const token = localStorage.getItem('token');
const user  = JSON.parse(localStorage.getItem('user') || 'null');
if (!token || !user) { window.location.href = '/'; }

// ── DOM ───────────────────────────────────────────────────────────────────────
const navUser         = document.getElementById('navUser');
const logoutBtn       = document.getElementById('logoutBtn');
const profileInitials = document.getElementById('profileInitials');
const profileName     = document.getElementById('profileName');
const profileEmail    = document.getElementById('profileEmail');
const profileFaceBadge= document.getElementById('profileFaceBadge');
const faceRegisterLink= document.getElementById('faceRegisterLink');
const statToday       = document.getElementById('statToday');
const statTotal       = document.getElementById('statTotal');
const statLastSeen    = document.getElementById('statLastSeen');
const logsBody        = document.getElementById('logsBody');
const tableAlert      = document.getElementById('tableAlert');
const pagination      = document.getElementById('pagination');
const filterDate      = document.getElementById('filterDate');
const applyFilter     = document.getElementById('applyFilter');
const clearFilter     = document.getElementById('clearFilter');

// ── Pagination state ──────────────────────────────────────────────────────────
const PAGE_SIZE = 15;
let currentPage  = 1;
let currentDate  = '';
let totalLogs    = 0;

// ── Helpers ───────────────────────────────────────────────────────────────────
function initials(name) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
}
function formatDate(ts) {
  return new Date(ts).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}
function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
function apiFetch(url) {
  return fetch(url, { headers: { Authorization: `Bearer ${token}` } });
}
function showTableAlert(msg, type = 'error') {
  tableAlert.textContent = msg;
  tableAlert.className   = `alert alert-${type}`;
}

// ── Profile section ───────────────────────────────────────────────────────────
async function loadProfile() {
  navUser.textContent = user.name;
  profileInitials.textContent = initials(user.name);
  profileName.textContent     = user.name;
  profileEmail.textContent    = user.email;

  try {
    const res  = await apiFetch('/api/auth/me');
    const data = await res.json();
    if (res.ok && data.hasFaceProfile) {
      profileFaceBadge.textContent = 'Face profile active';
      profileFaceBadge.className   = 'badge badge-success';
      faceRegisterLink.textContent = 'Update Face';
    }
  } catch { /* non-critical */ }
}

// ── Stats ─────────────────────────────────────────────────────────────────────
async function loadStats() {
  try {
    // Today
    const todayRes  = await apiFetch('/api/attendance/today');
    const todayData = await todayRes.json();
    statToday.textContent = todayData.logs ? todayData.logs.length : 0;

    // Total (first page with large limit for count)
    const totalRes  = await apiFetch('/api/attendance?limit=1&offset=0');
    // We'll count after fetching; use the logs endpoint properly
    // (We'll update totalLogs after fetchLogs)

    if (todayData.logs && todayData.logs.length > 0) {
      const last = todayData.logs[0];
      statLastSeen.textContent = formatTime(last.timestamp);
    } else {
      statLastSeen.textContent = '—';
    }
  } catch { /* non-critical */ }
}

// ── Logs table ────────────────────────────────────────────────────────────────
async function fetchLogs(page = 1) {
  currentPage = page;
  const offset = (page - 1) * PAGE_SIZE;

  let url = `/api/attendance?limit=${PAGE_SIZE}&offset=${offset}`;
  if (currentDate) url += `&date=${currentDate}`;

  logsBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Loading…</td></tr>';

  try {
    const res  = await apiFetch(url);
    const data = await res.json();

    if (!res.ok) {
      showTableAlert(data.error || 'Failed to load logs.');
      logsBody.innerHTML = '';
      return;
    }

    const logs = data.logs || [];

    // Update total count stat (rough estimate — count all visible rows)
    if (page === 1 && !currentDate) {
      // Fetch total separately with a large limit
      apiFetch('/api/attendance?limit=9999').then(r => r.json()).then(d => {
        totalLogs = d.logs ? d.logs.length : 0;
        statTotal.textContent = totalLogs;
        renderPagination(totalLogs);
      }).catch(() => {});
    }

    if (logs.length === 0) {
      logsBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No records found.</td></tr>';
      pagination.innerHTML = '';
      return;
    }

    logsBody.innerHTML = logs.map((log, i) => `
      <tr>
        <td>${offset + i + 1}</td>
        <td>${escapeHtml(log.name)}</td>
        <td>
          <span class="${log.type === 'check-in' ? 'type-checkin' : 'type-checkout'}">
            ${log.type === 'check-in' ? '↗ Check-In' : '↙ Check-Out'}
          </span>
        </td>
        <td>${formatDate(log.timestamp)}</td>
        <td>${formatTime(log.timestamp)}</td>
      </tr>
    `).join('');
  } catch {
    showTableAlert('Network error — is the server running?');
    logsBody.innerHTML = '';
  }
}

function renderPagination(total) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) { pagination.innerHTML = ''; return; }

  let html = '';
  for (let p = 1; p <= pages; p++) {
    html += `<button class="${p === currentPage ? 'active' : ''}" data-page="${p}">${p}</button>`;
  }
  pagination.innerHTML = html;

  pagination.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => fetchLogs(parseInt(btn.dataset.page)));
  });
}

// ── Filter ────────────────────────────────────────────────────────────────────
applyFilter.addEventListener('click', () => {
  currentDate = filterDate.value;
  fetchLogs(1);
});
clearFilter.addEventListener('click', () => {
  filterDate.value = '';
  currentDate      = '';
  fetchLogs(1);
});

// ── Logout ────────────────────────────────────────────────────────────────────
logoutBtn.addEventListener('click', () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/';
});

// ── XSS helper ───────────────────────────────────────────────────────────────
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Boot ──────────────────────────────────────────────────────────────────────
loadProfile();
loadStats();
fetchLogs(1);
