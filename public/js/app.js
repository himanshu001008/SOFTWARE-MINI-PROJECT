import { api } from './api.js';
import {
  closeModal,
  escapeHtml,
  formatStatusLabel,
  generateTimeOptions,
  openModal,
  renderBarRows,
  showToast,
  todayDateString,
  wireModalEvents,
} from './components.js';

const state = {
  route: 'catalog',
  user: null,
  meta: {
    safetyTiers: {},
    categories: ['Electronics', 'Fabrication', 'Computing', 'Chemistry & Bio', 'Optics'],
  },
  instruments: [],
  filters: {
    search: '',
    category: 'all',
    status: 'all',
  },
  bookings: [],
  bookingFilter: 'all',
  bookingScope: 'mine',
  faults: [],
  faultFilter: 'all',
  analytics: null,
  roster: [],
};

function userHasTier(user, tierCode) {
  if (!tierCode) return true;
  if (!user) return false;
  if (user.role === 'technician') return true;
  return (user.certifications ?? []).some(
    (c) => c.tierCode === tierCode && c.status === 'active'
  );
}

function setRoute(nextRoute) {
  const valid = ['catalog', 'bookings', 'faults', 'operations'];
  state.route = valid.includes(nextRoute) ? nextRoute : 'catalog';
  window.location.hash = `#${state.route}`;

  document.querySelectorAll('.nav-link').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === state.route);
  });

  // Close mobile drawer after navigation
  const drawer = document.getElementById('mobile-nav-drawer');
  const toggle = document.getElementById('mobile-menu-toggle');
  drawer?.classList.add('hidden');
  toggle?.setAttribute('aria-expanded', 'false');

  renderCurrentRoute();
}

function renderTopbarUser() {
  const container = document.getElementById('user-pill-container');
  if (!container) return;

  if (!state.user) {
    container.innerHTML = `
      <button type="button" class="btn btn-primary btn-sm" id="open-auth-btn">
        Sign In / Register
      </button>
    `;
    document.getElementById('open-auth-btn')?.addEventListener('click', () => {
      openAuthModal('login');
    });
    return;
  }

  const roleClass = state.user.role === 'technician' ? 'tech' : '';
  container.innerHTML = `
    <div class="user-pill">
      <div class="user-pill-meta">
        <span class="user-pill-name">${escapeHtml(state.user.name)}</span>
        <span class="role-tag ${roleClass}">${escapeHtml(state.user.role)}</span>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="logout-btn">Sign Out</button>
    </div>
  `;

  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    try {
      await api.logout();
      state.user = null;
      state.bookings = [];
      state.analytics = null;
      state.roster = [];
      renderTopbarUser();
      renderCurrentRoute();
      showToast('Signed out of PulseLab.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function openAuthModal(initialMode = 'login') {
  openModal({
    title: initialMode === 'register' ? 'Create Student Account' : 'Sign In to PulseLab',
    html: `
      <div class="pill-group" style="margin-bottom: 14px;">
        <button type="button" class="filter-pill ${initialMode === 'login' ? 'active' : ''}" id="tab-login">Sign In</button>
        <button type="button" class="filter-pill ${initialMode === 'register' ? 'active' : ''}" id="tab-register">Register Student</button>
      </div>
      <div id="auth-form-container"></div>
    `,
    onMount: (root) => {
      const container = root.querySelector('#auth-form-container');
      const tabLogin = root.querySelector('#tab-login');
      const tabRegister = root.querySelector('#tab-register');

      function showLogin() {
        tabLogin.classList.add('active');
        tabRegister.classList.remove('active');
        document.getElementById('modal-title').textContent = 'Sign In to PulseLab';
        container.innerHTML = `
          <form id="login-form" class="form-grid">
            <div id="auth-error" class="alert alert-error hidden"></div>
            <div class="field">
              <label for="login-email">Academic Email</label>
              <input id="login-email" name="email" type="email" class="input" required placeholder="name@demo.pulselab.edu" />
            </div>
            <div class="field">
              <label for="login-password">Password</label>
              <input id="login-password" name="password" type="password" class="input" required placeholder="Enter password" />
            </div>
            <button type="submit" class="btn btn-primary">Sign In</button>
          </form>
          <div class="demo-box">
            <p><strong>Fictional Demo Accounts:</strong> Click to fill &amp; explore immediately</p>
            <div class="demo-btn-row">
              <button type="button" class="btn btn-secondary btn-sm demo-fill" data-email="priya.nair@demo.pulselab.edu" data-pass="DemoStudent!2026">
                Demo Student (Priya Nair)
              </button>
              <button type="button" class="btn btn-secondary btn-sm demo-fill" data-email="rohan.k@demo.pulselab.edu" data-pass="DemoStudent!2026">
                Demo Student (Rohan Kulkarni)
              </button>
              <button type="button" class="btn btn-secondary btn-sm demo-fill" data-email="vikram.sen@demo.pulselab.edu" data-pass="DemoTech!2026">
                Demo Lab Technician (Vikram Sen)
              </button>
            </div>
          </div>
        `;

        container.querySelectorAll('.demo-fill').forEach((btn) => {
          btn.addEventListener('click', () => {
            container.querySelector('#login-email').value = btn.dataset.email;
            container.querySelector('#login-password').value = btn.dataset.pass;
          });
        });

        container.querySelector('#login-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const errBox = container.querySelector('#auth-error');
          errBox.classList.add('hidden');
          const email = container.querySelector('#login-email').value.trim();
          const password = container.querySelector('#login-password').value;
          try {
            const res = await api.login({ email, password });
            state.user = res.user;
            closeModal();
            renderTopbarUser();
            renderCurrentRoute();
            showToast(`Welcome back, ${res.user.name}`, 'success');
          } catch (err) {
            errBox.textContent = err.message;
            errBox.classList.remove('hidden');
          }
        });
      }

      function showRegister() {
        tabRegister.classList.add('active');
        tabLogin.classList.remove('active');
        document.getElementById('modal-title').textContent = 'Create Student Account';
        container.innerHTML = `
          <form id="register-form" class="form-grid">
            <div id="auth-error" class="alert alert-error hidden"></div>
            <div class="form-row-2">
              <div class="field">
                <label for="reg-name">Full Name</label>
                <input id="reg-name" type="text" class="input" required minlength="2" placeholder="Asha Menon" />
              </div>
              <div class="field">
                <label for="reg-uid">University ID</label>
                <input id="reg-uid" type="text" class="input" required minlength="4" placeholder="STU-2026-205" />
              </div>
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="reg-email">Academic Email</label>
                <input id="reg-email" type="email" class="input" required placeholder="asha@campus.edu" />
              </div>
              <div class="field">
                <label for="reg-dept">Department</label>
                <input id="reg-dept" type="text" class="input" required placeholder="Mechanical Engineering" />
              </div>
            </div>
            <div class="field">
              <label for="reg-pass">Password (min 8 characters)</label>
              <input id="reg-pass" type="password" class="input" required minlength="8" />
            </div>
            <button type="submit" class="btn btn-primary">Create Student Account</button>
          </form>
        `;

        container.querySelector('#register-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const errBox = container.querySelector('#auth-error');
          errBox.classList.add('hidden');
          try {
            const res = await api.register({
              name: container.querySelector('#reg-name').value.trim(),
              universityId: container.querySelector('#reg-uid').value.trim(),
              email: container.querySelector('#reg-email').value.trim(),
              department: container.querySelector('#reg-dept').value.trim(),
              password: container.querySelector('#reg-pass').value,
            });
            state.user = res.user;
            closeModal();
            renderTopbarUser();
            renderCurrentRoute();
            showToast(`Account created for ${res.user.name}`, 'success');
          } catch (err) {
            errBox.textContent = err.message;
            errBox.classList.remove('hidden');
          }
        });
      }

      tabLogin.addEventListener('click', showLogin);
      tabRegister.addEventListener('click', showRegister);
      if (initialMode === 'register') showRegister();
      else showLogin();
    },
  });
}

async function openInstrumentModal(instrumentId) {
  let selectedDate = todayDateString();
  let selectedSlots = [];

  openModal({
    title: 'Instrument Schedule & Reservation',
    html: `<div class="loading-panel">Loading instrument timeline...</div>`,
    onMount: async (bodyEl) => {
      async function loadAndRender() {
        try {
          const detail = await api.getInstrument(instrumentId, selectedDate);
          const inst = detail.instrument;
          const timeOpts = generateTimeOptions(8, 20);
          const slotStarts = timeOpts.slice(0, -1); // 08:00..19:30

          const isSlotBooked = (slotStart) => {
            const idx = timeOpts.indexOf(slotStart);
            const slotEnd = timeOpts[idx + 1];
            return detail.bookings.some(
              (b) =>
                b.status !== 'cancelled' &&
                b.startTime < slotEnd &&
                b.endTime > slotStart
            );
          };

          const hasTier = userHasTier(state.user, inst.requiredTier);
          const canBook =
            Boolean(state.user) && inst.status === 'operational' && hasTier;

          let startVal = '09:00';
          let endVal = '10:00';
          if (selectedSlots.length > 0) {
            const sorted = [...selectedSlots].sort();
            startVal = sorted[0];
            const lastIdx = timeOpts.indexOf(sorted[sorted.length - 1]);
            endVal = timeOpts[lastIdx + 1] ?? '20:00';
          }

          bodyEl.innerHTML = `
            <div class="form-grid">
              <div class="card-top">
                <span class="code-badge">${escapeHtml(inst.code)}</span>
                <span class="status-badge status-${escapeHtml(inst.status)}">${escapeHtml(inst.status)}</span>
              </div>
              <div>
                <h3 style="margin: 0 0 4px;">${escapeHtml(inst.name)}</h3>
                <div class="instrument-meta">${escapeHtml(inst.category)} &middot; ${escapeHtml(inst.labRoom)} &middot; Max slot: ${inst.maxSlotMinutes} min</div>
                <p style="margin: 8px 0; color: var(--ink-muted); font-size: 0.9rem;">${escapeHtml(inst.description)}</p>
                <div class="instrument-specs">${escapeHtml(inst.specs)}</div>
              </div>

              <div class="cert-indicator ${hasTier || !inst.requiredTier ? 'ok' : 'locked'}">
                Safety requirement: <strong>${escapeHtml(inst.requiredTierLabel)}</strong>
                ${
                  !state.user
                    ? ' — Sign in to check certification & reserve.'
                    : hasTier
                    ? ' (Verified for your account)'
                    : ' (Not yet certified on your account)'
                }
              </div>

              <div class="panel" style="margin: 0; padding: 14px;">
                <div class="panel-header" style="margin-bottom: 8px;">
                  <h3 style="font-size: 0.98rem;">Daily Slot Timeline</h3>
                  <input type="date" id="modal-slot-date" class="input" style="width: auto;" value="${escapeHtml(selectedDate)}" min="${todayDateString()}" />
                </div>
                <p style="margin: 0 0 6px; font-size: 0.8rem; color: var(--ink-soft);">
                  Click contiguous open 30-minute blocks to fill your start &amp; end time.
                </p>
                <div class="timeline-grid" id="timeline-grid">
                  ${slotStarts
                    .map((slot) => {
                      const booked = isSlotBooked(slot);
                      const isSelected = selectedSlots.includes(slot);
                      return `
                        <button
                          type="button"
                          class="slot-cell ${booked ? 'booked' : ''} ${isSelected ? 'selected' : ''}"
                          data-slot="${slot}"
                          ${booked ? 'disabled aria-label="' + slot + ' booked"' : ''}
                        >${slot}</button>
                      `;
                    })
                    .join('')}
                </div>
                ${
                  detail.bookings.length
                    ? `<div style="font-size: 0.82rem; color: var(--ink-muted);">
                         <strong>Reserved on ${escapeHtml(selectedDate)}:</strong>
                         ${detail.bookings
                           .map(
                             (b) =>
                               `${escapeHtml(b.startTime)}–${escapeHtml(b.endTime)} (${escapeHtml(b.bookedByName)})`
                           )
                           .join(' &bull; ')}
                       </div>`
                    : `<div style="font-size: 0.82rem; color: var(--ink-soft);">All 08:00–20:00 slots currently open on ${escapeHtml(selectedDate)}.</div>`
                }
              </div>

              ${
                !state.user
                  ? `<div class="alert alert-info">
                       Sign in with a student or technician account to reserve this instrument.
                       <div style="margin-top: 8px;">
                         <button type="button" class="btn btn-primary btn-sm" id="modal-signin-cta">Sign In / Demo Accounts</button>
                       </div>
                     </div>`
                  : inst.status !== 'operational'
                  ? `<div class="alert alert-warn">
                       Reservations are paused while this instrument is marked <strong>${escapeHtml(inst.status)}</strong>.
                     </div>`
                  : !hasTier
                  ? `<div class="alert alert-warn">
                       Your account does not hold <strong>${escapeHtml(inst.requiredTierLabel)}</strong> yet. Ask a lab technician in Lab Console to verify your safety clearance, or book an Open Access instrument.
                     </div>`
                  : ''
              }

              ${
                canBook
                  ? `<form id="booking-form" class="form-grid">
                <div id="booking-form-error" class="alert alert-error hidden"></div>
                <div class="form-row-2">
                  <div class="field">
                    <label for="book-start">Start Time</label>
                    <select id="book-start" class="select">
                      ${timeOpts
                        .slice(0, -1)
                        .map(
                          (t) =>
                            `<option value="${t}" ${t === startVal ? 'selected' : ''}>${t}</option>`
                        )
                        .join('')}
                    </select>
                  </div>
                  <div class="field">
                    <label for="book-end">End Time</label>
                    <select id="book-end" class="select">
                      ${timeOpts
                        .slice(1)
                        .map(
                          (t) =>
                            `<option value="${t}" ${t === endVal ? 'selected' : ''}>${t}</option>`
                        )
                        .join('')}
                    </select>
                  </div>
                </div>
                <div class="field">
                  <label for="book-purpose">Experiment / Usage Purpose</label>
                  <input id="book-purpose" type="text" class="input" required minlength="5" maxlength="240" placeholder="e.g., Measure SPI clock jitter on controller Rev-B" />
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; align-items: center;">
                  <button type="button" class="btn btn-secondary btn-sm" id="modal-report-fault-btn">Report Fault</button>
                  <button type="submit" class="btn btn-primary">Confirm Reservation</button>
                </div>
              </form>`
                  : ''
              }

              ${
                state.user && !canBook
                  ? `<div><button type="button" class="btn btn-secondary btn-sm" id="modal-report-fault-btn">Report Fault on Instrument</button></div>`
                  : ''
              }
            </div>
          `;

          bodyEl.querySelector('#modal-slot-date')?.addEventListener('change', (e) => {
            selectedDate = e.target.value || todayDateString();
            selectedSlots = [];
            loadAndRender();
          });

          bodyEl.querySelectorAll('.slot-cell:not(.booked)').forEach((btn) => {
            btn.addEventListener('click', () => {
              const slot = btn.dataset.slot;
              if (selectedSlots.includes(slot)) {
                selectedSlots = selectedSlots.filter((s) => s !== slot);
              } else if (selectedSlots.length === 0) {
                selectedSlots = [slot];
              } else {
                const startIdx = timeOpts.indexOf(selectedSlots[0]);
                const clickedIdx = timeOpts.indexOf(slot);
                const lo = Math.min(startIdx, clickedIdx);
                const hi = Math.max(startIdx, clickedIdx);
                const span = timeOpts.slice(lo, hi + 1);
                if (span.every((s) => !isSlotBooked(s))) {
                  selectedSlots = span;
                } else {
                  selectedSlots = [slot];
                }
              }
              loadAndRender();
            });
          });

          bodyEl.querySelector('#modal-signin-cta')?.addEventListener('click', () => {
            openAuthModal('login');
          });

          bodyEl.querySelector('#modal-report-fault-btn')?.addEventListener('click', () => {
            openReportFaultModal(inst.id);
          });

          bodyEl.querySelector('#booking-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const errBox = bodyEl.querySelector('#booking-form-error');
            errBox.classList.add('hidden');
            try {
              await api.createBooking({
                instrumentId: inst.id,
                bookingDate: selectedDate,
                startTime: bodyEl.querySelector('#book-start').value,
                endTime: bodyEl.querySelector('#book-end').value,
                purpose: bodyEl.querySelector('#book-purpose').value.trim(),
              });
              closeModal();
              showToast(`Reserved ${inst.code} for ${selectedDate}`, 'success');
              await loadCatalog();
            } catch (err) {
              errBox.textContent = err.message;
              errBox.classList.remove('hidden');
            }
          });
        } catch (err) {
          bodyEl.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
        }
      }

      loadAndRender();
    },
  });
}

function openReportFaultModal(preselectedInstrumentId = null) {
  if (!state.user) {
    openAuthModal('login');
    return;
  }

  openModal({
    title: 'Report Equipment Fault',
    html: `
      <form id="fault-form" class="form-grid">
        <div id="fault-form-error" class="alert alert-error hidden"></div>
        <div class="field">
          <label for="fault-instrument">Instrument</label>
          <select id="fault-instrument" class="select" required>
            <option value="">Select an instrument...</option>
            ${state.instruments
              .map(
                (i) =>
                  `<option value="${i.id}" ${Number(preselectedInstrumentId) === i.id ? 'selected' : ''}>${escapeHtml(i.code)} — ${escapeHtml(i.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label for="fault-severity">Severity</label>
            <select id="fault-severity" class="select">
              <option value="low">Low — Minor accessory / wear</option>
              <option value="medium" selected>Medium — Partial degradation</option>
              <option value="high">High — Blocks normal experiments</option>
              <option value="critical">Critical — Safety / hardware hazard</option>
            </select>
          </div>
          <div class="field">
            <label for="fault-title">Short Summary</label>
            <input id="fault-title" type="text" class="input" required minlength="5" maxlength="120" placeholder="e.g., Probe 2 connector loose" />
          </div>
        </div>
        <div class="field">
          <label for="fault-desc">Observed Symptoms &amp; Context</label>
          <textarea id="fault-desc" class="textarea" required minlength="10" maxlength="1000" placeholder="Describe what happened, error codes, or safety observations..."></textarea>
        </div>
        <button type="submit" class="btn btn-primary">Submit Fault Report</button>
      </form>
    `,
    onMount: (root) => {
      root.querySelector('#fault-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = root.querySelector('#fault-form-error');
        errBox.classList.add('hidden');
        try {
          await api.createFault({
            instrumentId: Number(root.querySelector('#fault-instrument').value),
            severity: root.querySelector('#fault-severity').value,
            title: root.querySelector('#fault-title').value.trim(),
            description: root.querySelector('#fault-desc').value.trim(),
          });
          closeModal();
          showToast('Fault report logged for lab technician review.', 'success');
          if (state.route === 'faults') await renderFaultsView();
          else await loadCatalog();
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.remove('hidden');
        }
      });
    },
  });
}

async function loadCatalog() {
  const res = await api.listInstruments(state.filters);
  state.instruments = res.instruments;
  if (state.route === 'catalog') {
    renderCatalogView();
  }
}

function renderCatalogView() {
  const root = document.getElementById('app-root');
  const total = state.instruments.length;
  const operational = state.instruments.filter((i) => i.status === 'operational').length;
  const maintenance = state.instruments.filter((i) => i.status !== 'operational').length;
  const activeCertCount = state.user
    ? state.user.role === 'technician'
      ? Object.keys(state.meta.safetyTiers).length
      : (state.user.certifications ?? []).filter((c) => c.status === 'active').length
    : 0;

  root.innerHTML = `
    <section class="hero-banner">
      <div>
        <h1>Shared Lab &amp; Instrument Grid</h1>
        <p>Inspect real-time instrument readiness, verify required safety tiers, and reserve 30-minute lab slots without conflicts.</p>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <button type="button" class="btn btn-secondary" id="hero-fault-btn">Report Fault</button>
        ${
          !state.user
            ? `<button type="button" class="btn btn-primary" id="hero-signin-btn">Sign In to Reserve</button>`
            : ''
        }
      </div>
    </section>

    <section class="kpi-grid" aria-label="Lab readiness overview">
      <div class="kpi-card">
        <div class="kpi-label">Visible Instruments</div>
        <div class="kpi-value">${total}</div>
        <div class="kpi-sub">Across 5 campus labs</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Operational Ready</div>
        <div class="kpi-value">${operational}</div>
        <div class="kpi-sub">Available for slot booking</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Maintenance / Offline</div>
        <div class="kpi-value">${maintenance}</div>
        <div class="kpi-sub">Flagged for technician service</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Your Safety Tiers</div>
        <div class="kpi-value">${state.user ? activeCertCount : '—'}</div>
        <div class="kpi-sub">${state.user ? escapeHtml(state.user.role) + ' clearance' : 'Sign in to view clearance'}</div>
      </div>
    </section>

    <section class="toolbar-card" aria-label="Filter instruments">
      <div class="toolbar-row">
        <div class="search-wrap">
          <label for="catalog-search" class="skip-link">Search instruments</label>
          <input
            id="catalog-search"
            type="search"
            class="input"
            placeholder="Search by instrument name, code (e.g. ECE-OSC-01), room, or spec..."
            value="${escapeHtml(state.filters.search)}"
          />
        </div>
        <div style="min-width: 180px;">
          <label for="catalog-status" class="skip-link">Filter by status</label>
          <select id="catalog-status" class="select">
            <option value="all" ${state.filters.status === 'all' ? 'selected' : ''}>All Statuses</option>
            <option value="operational" ${state.filters.status === 'operational' ? 'selected' : ''}>Operational Only</option>
            <option value="maintenance" ${state.filters.status === 'maintenance' ? 'selected' : ''}>In Maintenance</option>
            <option value="offline" ${state.filters.status === 'offline' ? 'selected' : ''}>Offline</option>
          </select>
        </div>
      </div>
      <div class="pill-group" role="group" aria-label="Category filter">
        <button type="button" class="filter-pill ${state.filters.category === 'all' ? 'active' : ''}" data-cat="all">All Categories</button>
        ${state.meta.categories
          .map(
            (cat) => `
              <button type="button" class="filter-pill ${state.filters.category === cat ? 'active' : ''}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>
            `
          )
          .join('')}
      </div>
    </section>

    ${
      state.instruments.length === 0
        ? `<div class="empty-state">
             <p>No instruments matched your search or filters.</p>
             <button type="button" class="btn btn-secondary" id="reset-filters-btn">Reset Filters</button>
           </div>`
        : `<section class="cards-grid" aria-label="Instrument catalog">
             ${state.instruments
               .map((inst) => {
                 const hasTier = userHasTier(state.user, inst.requiredTier);
                 const tierNote = !inst.requiredTier
                   ? 'Open Access'
                   : state.user
                   ? hasTier
                     ? `Cleared: ${inst.requiredTier}`
                     : `Requires ${inst.requiredTier}`
                   : `Requires ${inst.requiredTier}`;
                 return `
                   <article class="instrument-card">
                     <div class="form-grid" style="gap: 8px;">
                       <div class="card-top">
                         <span class="code-badge">${escapeHtml(inst.code)}</span>
                         <span class="status-badge status-${escapeHtml(inst.status)}">${escapeHtml(inst.status)}</span>
                       </div>
                       <h2 class="instrument-title">${escapeHtml(inst.name)}</h2>
                       <div class="instrument-meta">${escapeHtml(inst.category)} &middot; ${escapeHtml(inst.labRoom)}</div>
                       <div class="instrument-specs">${escapeHtml(inst.specs)}</div>
                       <div class="cert-indicator ${hasTier || !inst.requiredTier ? 'ok' : 'locked'}">
                         ${escapeHtml(tierNote)}
                       </div>
                     </div>
                     <div class="card-footer">
                       <span class="card-stats">
                         ${inst.todayBookingCount} today &middot; ${inst.openFaultCount} open fault${inst.openFaultCount === 1 ? '' : 's'}
                       </span>
                       <button type="button" class="btn btn-primary btn-sm inspect-inst-btn" data-id="${inst.id}" data-code="${escapeHtml(inst.code)}">
                         ${inst.status === 'operational' ? 'Schedule' : 'Inspect'}
                       </button>
                     </div>
                   </article>
                 `;
               })
               .join('')}
           </section>`
    }
  `;

  document.getElementById('hero-fault-btn')?.addEventListener('click', () => openReportFaultModal());
  document.getElementById('hero-signin-btn')?.addEventListener('click', () => openAuthModal('login'));

  let searchTimer = null;
  document.getElementById('catalog-search')?.addEventListener('input', (e) => {
    state.filters.search = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      loadCatalog();
    }, 180);
  });

  document.getElementById('catalog-status')?.addEventListener('change', (e) => {
    state.filters.status = e.target.value;
    loadCatalog();
  });

  root.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filters.category = btn.dataset.cat;
      loadCatalog();
    });
  });

  document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
    state.filters = { search: '', category: 'all', status: 'all' };
    loadCatalog();
  });

  root.querySelectorAll('.inspect-inst-btn').forEach((btn) => {
    btn.addEventListener('click', () => openInstrumentModal(Number(btn.dataset.id)));
  });
}

async function renderBookingsView() {
  const root = document.getElementById('app-root');

  if (!state.user) {
    root.innerHTML = `
      <div class="panel empty-state">
        <h2>Sign in to manage lab bookings</h2>
        <p>View your upcoming equipment slots, check in on arrival, or cancel reservations.</p>
        <button type="button" class="btn btn-primary" id="bookings-signin-btn">Sign In / Demo Accounts</button>
      </div>
    `;
    document.getElementById('bookings-signin-btn')?.addEventListener('click', () => openAuthModal('login'));
    return;
  }

  root.innerHTML = `<div class="loading-panel">Loading reservations...</div>`;
  try {
    const res = await api.listBookings({
      scope: state.user.role === 'technician' ? state.bookingScope : 'mine',
      status: state.bookingFilter,
    });
    state.bookings = res.bookings;
  } catch (err) {
    root.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    return;
  }

  const isTech = state.user.role === 'technician';

  root.innerHTML = `
    <section class="hero-banner">
      <div>
        <h1>Lab Reservations</h1>
        <p>Track confirmed slots, check in when starting bench work, or release unused time.</p>
      </div>
      <button type="button" class="btn btn-primary" id="goto-catalog-btn">+ New Reservation</button>
    </section>

    <div class="toolbar-card">
      <div class="toolbar-row">
        <div class="pill-group">
          ${['all', 'confirmed', 'checked_in', 'completed', 'cancelled']
            .map(
              (st) => `
                <button type="button" class="filter-pill ${state.bookingFilter === st ? 'active' : ''}" data-bstatus="${st}">
                  ${escapeHtml(st === 'all' ? 'All Bookings' : formatStatusLabel(st))}
                </button>
              `
            )
            .join('')}
        </div>
        ${
          isTech
            ? `<div class="pill-group">
                 <button type="button" class="filter-pill ${state.bookingScope === 'mine' ? 'active' : ''}" data-bscope="mine">My Slots</button>
                 <button type="button" class="filter-pill ${state.bookingScope === 'all' ? 'active' : ''}" data-bscope="all">All Lab Slots</button>
               </div>`
            : ''
        }
      </div>
    </div>

    ${
      state.bookings.length === 0
        ? `<div class="empty-state">
             <p>No reservations found for this filter.</p>
             <button type="button" class="btn btn-secondary" id="empty-browse-btn">Browse Instruments</button>
           </div>`
        : `<div class="list-stack">
             ${state.bookings
               .map(
                 (b) => `
                   <article class="list-item">
                     <div class="list-item-main">
                       <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 6px;">
                         <span class="code-badge">${escapeHtml(b.instrumentCode)}</span>
                         <span class="status-badge status-${escapeHtml(b.status)}">${escapeHtml(formatStatusLabel(b.status))}</span>
                         <strong>${escapeHtml(b.bookingDate)} &middot; ${escapeHtml(b.startTime)}–${escapeHtml(b.endTime)}</strong>
                       </div>
                       <div style="font-weight: 600;">${escapeHtml(b.instrumentName)}</div>
                       <div class="instrument-meta">${escapeHtml(b.labRoom)} &middot; Reserved by ${escapeHtml(b.userName)} (${escapeHtml(b.universityId)})</div>
                       <div style="margin-top: 6px; font-size: 0.88rem; color: var(--ink-muted);">Purpose: ${escapeHtml(b.purpose)}</div>
                       ${b.flagNote ? `<div class="flag-banner">${escapeHtml(b.flagNote)}</div>` : ''}
                       ${b.cancelReason ? `<div style="margin-top: 6px; font-size: 0.82rem; color: var(--ink-soft);">Cancellation note: ${escapeHtml(b.cancelReason)}</div>` : ''}
                     </div>
                     <div class="list-item-actions">
                       ${
                         b.status === 'confirmed'
                           ? `<button type="button" class="btn btn-secondary btn-sm booking-action-btn" data-id="${b.id}" data-action="checked_in">Check In</button>
                              <button type="button" class="btn btn-danger btn-sm booking-cancel-btn" data-id="${b.id}">Cancel</button>`
                           : ''
                       }
                       ${
                         b.status === 'checked_in'
                           ? `<button type="button" class="btn btn-primary btn-sm booking-action-btn" data-id="${b.id}" data-action="completed">Mark Completed</button>`
                           : ''
                       }
                     </div>
                   </article>
                 `
               )
               .join('')}
           </div>`
    }
  `;

  document.getElementById('goto-catalog-btn')?.addEventListener('click', () => setRoute('catalog'));
  document.getElementById('empty-browse-btn')?.addEventListener('click', () => setRoute('catalog'));

  root.querySelectorAll('[data-bstatus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.bookingFilter = btn.dataset.bstatus;
      renderBookingsView();
    });
  });

  root.querySelectorAll('[data-bscope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.bookingScope = btn.dataset.bscope;
      renderBookingsView();
    });
  });

  root.querySelectorAll('.booking-action-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.updateBookingStatus(Number(btn.dataset.id), btn.dataset.action);
        showToast('Booking status updated.', 'success');
        renderBookingsView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  root.querySelectorAll('.booking-cancel-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bookingId = Number(btn.dataset.id);
      openModal({
        title: 'Cancel Reservation',
        html: `
          <form id="cancel-booking-form" class="form-grid">
            <div class="field">
              <label for="cancel-reason-input">Cancellation Reason</label>
              <input id="cancel-reason-input" type="text" class="input" placeholder="Schedule conflict / experiment moved" value="Schedule changed" />
            </div>
            <div style="display: flex; justify-content: flex-end; gap: 8px;">
              <button type="button" class="btn btn-secondary" id="abort-cancel-btn">Keep Booking</button>
              <button type="submit" class="btn btn-danger">Confirm Cancellation</button>
            </div>
          </form>
        `,
        onMount: (m) => {
          m.querySelector('#abort-cancel-btn').addEventListener('click', closeModal);
          m.querySelector('#cancel-booking-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              const reason = m.querySelector('#cancel-reason-input').value.trim();
              await api.cancelBooking(bookingId, reason);
              closeModal();
              showToast('Reservation cancelled.', 'success');
              renderBookingsView();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        },
      });
    });
  });
}

async function renderFaultsView() {
  const root = document.getElementById('app-root');
  root.innerHTML = `<div class="loading-panel">Loading fault reports...</div>`;
  try {
    const res = await api.listFaults({ status: state.faultFilter });
    state.faults = res.faults;
  } catch (err) {
    root.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    return;
  }

  const isTech = state.user?.role === 'technician';

  root.innerHTML = `
    <section class="hero-banner">
      <div>
        <h1>Fault Reports &amp; Maintenance Log</h1>
        <p>Transparent log of instrument anomalies, technician triage progress, and maintenance status.</p>
      </div>
      <button type="button" class="btn btn-primary" id="new-fault-btn">+ Report Fault</button>
    </section>

    <div class="toolbar-card">
      <div class="pill-group">
        ${['all', 'open', 'in_progress', 'resolved']
          .map(
            (st) => `
              <button type="button" class="filter-pill ${state.faultFilter === st ? 'active' : ''}" data-fstatus="${st}">
                ${escapeHtml(st === 'all' ? 'All Tickets' : formatStatusLabel(st))}
              </button>
            `
          )
          .join('')}
      </div>
    </div>

    ${
      state.faults.length === 0
        ? `<div class="empty-state"><p>No fault reports match this filter.</p></div>`
        : `<div class="list-stack">
             ${state.faults
               .map(
                 (f) => `
                   <article class="list-item">
                     <div class="list-item-main">
                       <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 6px;">
                         <span class="code-badge">${escapeHtml(f.instrumentCode)}</span>
                         <span class="status-badge severity-${escapeHtml(f.severity)}">${escapeHtml(f.severity)} severity</span>
                         <span class="status-badge status-${escapeHtml(f.status)}">${escapeHtml(formatStatusLabel(f.status))}</span>
                       </div>
                       <div style="font-weight: 600;">${escapeHtml(f.title)}</div>
                       <div class="instrument-meta">${escapeHtml(f.instrumentName)} (currently ${escapeHtml(f.instrumentStatus)}) &middot; Reported by ${escapeHtml(f.reporterName)}</div>
                       <p style="margin: 6px 0 0; font-size: 0.88rem; color: var(--ink-muted);">${escapeHtml(f.description)}</p>
                       ${
                         f.resolutionNotes
                           ? `<div class="alert alert-info" style="margin-top: 8px; padding: 7px 10px;">
                                <strong>Technician Notes:</strong> ${escapeHtml(f.resolutionNotes)}
                              </div>`
                           : ''
                       }
                     </div>
                     <div class="list-item-actions">
                       ${
                         isTech
                           ? `<button type="button" class="btn btn-secondary btn-sm triage-fault-btn" data-id="${f.id}">Triage Ticket</button>`
                           : ''
                       }
                     </div>
                   </article>
                 `
               )
               .join('')}
           </div>`
    }
  `;

  document.getElementById('new-fault-btn')?.addEventListener('click', () => openReportFaultModal());
  root.querySelectorAll('[data-fstatus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.faultFilter = btn.dataset.fstatus;
      renderFaultsView();
    });
  });

  root.querySelectorAll('.triage-fault-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fault = state.faults.find((f) => f.id === Number(btn.dataset.id));
      if (!fault) return;
      openModal({
        title: `Triage Fault #${fault.id} (${fault.instrumentCode})`,
        html: `
          <form id="triage-form" class="form-grid">
            <div id="triage-err" class="alert alert-error hidden"></div>
            <div class="form-row-2">
              <div class="field">
                <label for="triage-status">Ticket Status</label>
                <select id="triage-status" class="select">
                  <option value="open" ${fault.status === 'open' ? 'selected' : ''}>Open</option>
                  <option value="in_progress" ${fault.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
                  <option value="resolved" ${fault.status === 'resolved' ? 'selected' : ''}>Resolved</option>
                </select>
              </div>
              <div class="field">
                <label for="triage-inst-status">Set Instrument Status</label>
                <select id="triage-inst-status" class="select">
                  <option value="operational" ${fault.instrumentStatus === 'operational' ? 'selected' : ''}>Operational</option>
                  <option value="maintenance" ${fault.instrumentStatus === 'maintenance' ? 'selected' : ''}>Maintenance</option>
                  <option value="offline" ${fault.instrumentStatus === 'offline' ? 'selected' : ''}>Offline</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label for="triage-notes">Resolution / Service Notes</label>
              <textarea id="triage-notes" class="textarea" placeholder="Parts ordered, calibration checks, or root cause...">${escapeHtml(fault.resolutionNotes)}</textarea>
            </div>
            <button type="submit" class="btn btn-primary">Save Triage Update</button>
          </form>
        `,
        onMount: (m) => {
          m.querySelector('#triage-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              await api.updateFault(fault.id, {
                status: m.querySelector('#triage-status').value,
                instrumentStatus: m.querySelector('#triage-inst-status').value,
                resolutionNotes: m.querySelector('#triage-notes').value.trim(),
              });
              closeModal();
              showToast('Fault ticket & instrument status updated.', 'success');
              await loadCatalog();
              renderFaultsView();
            } catch (err) {
              const box = m.querySelector('#triage-err');
              box.textContent = err.message;
              box.classList.remove('hidden');
            }
          });
        },
      });
    });
  });
}

async function renderOperationsView() {
  const root = document.getElementById('app-root');

  if (!state.user) {
    root.innerHTML = `
      <div class="panel empty-state">
        <h2>Lab Console &amp; Safety Clearances</h2>
        <p>Sign in to inspect your lab safety tier certifications, view utilization metrics, or manage instruments as a technician.</p>
        <button type="button" class="btn btn-primary" id="ops-signin-btn">Sign In / Demo Accounts</button>
      </div>
    `;
    document.getElementById('ops-signin-btn')?.addEventListener('click', () => openAuthModal('login'));
    return;
  }

  root.innerHTML = `<div class="loading-panel">Loading lab console &amp; analytics...</div>`;

  try {
    const analyticsRes = await api.getAnalytics();
    state.analytics = analyticsRes.summary;
    if (state.user.role === 'technician') {
      const usersRes = await api.listUsers();
      state.roster = usersRes.users;
    }
  } catch (err) {
    root.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    return;
  }

  const a = state.analytics;
  const isTech = state.user.role === 'technician';
  const tierEntries = Object.entries(state.meta.safetyTiers);

  root.innerHTML = `
    <section class="hero-banner">
      <div>
        <h1>${isTech ? 'Technician Operations Console' : 'Safety Clearances & Lab Utilization'}</h1>
        <p>${isTech ? 'Manage instrument inventory, verify student safety tiers, and monitor lab demand.' : 'Review your verified lab safety tiers and real-time campus lab utilization.'}</p>
      </div>
      ${
        isTech
          ? `<button type="button" class="btn btn-primary" id="add-instrument-btn">+ Add Instrument</button>`
          : ''
      }
    </section>

    <section class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Operational Instruments</div>
        <div class="kpi-value">${a.instruments.operational} / ${a.instruments.total}</div>
        <div class="kpi-sub">${a.instruments.maintenance} maintenance, ${a.instruments.offline} offline</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Upcoming Reservations</div>
        <div class="kpi-value">${a.upcomingBookings}</div>
        <div class="kpi-sub">${a.myUpcomingBookings} booked by you</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Open Fault Tickets</div>
        <div class="kpi-value">${a.faults.openCount + a.faults.inProgressCount}</div>
        <div class="kpi-sub">${a.faults.resolvedCount} resolved total</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Account Role</div>
        <div class="kpi-value" style="font-size: 1.25rem; text-transform: capitalize;">${escapeHtml(state.user.role)}</div>
        <div class="kpi-sub">${escapeHtml(state.user.universityId)} &middot; ${escapeHtml(state.user.department)}</div>
      </div>
    </section>

    <div class="analytics-grid">
      <section class="panel">
        <div class="panel-header"><h2>Bookings by Lab Category</h2></div>
        <div class="form-grid" style="gap: 10px;">
          ${renderBarRows(a.byCategory, 'category', 'bookingCount')}
        </div>
      </section>
      <section class="panel">
        <div class="panel-header"><h2>Most Utilized Instruments</h2></div>
        <div class="form-grid" style="gap: 10px;">
          ${renderBarRows(a.topInstruments, 'code', 'bookings')}
        </div>
      </section>
    </div>

    <section class="panel">
      <div class="panel-header">
        <h2>Your Safety Certification Matrix</h2>
      </div>
      <div class="cert-grid">
        ${tierEntries
          .map(([code, label]) => {
            const cleared = userHasTier(state.user, code);
            const record = (state.user.certifications ?? []).find((c) => c.tierCode === code);
            return `
              <div class="instrument-card" style="padding: 12px;">
                <div class="card-top">
                  <span class="code-badge">${escapeHtml(code)}</span>
                  <span class="status-badge ${cleared ? 'status-active' : 'status-maintenance'}">
                    ${cleared ? 'Cleared' : 'Not Cleared'}
                  </span>
                </div>
                <strong style="font-size: 0.92rem;">${escapeHtml(label)}</strong>
                <div class="instrument-meta">
                  ${
                    isTech
                      ? 'Technician role includes all safety clearances.'
                      : record?.notes
                      ? escapeHtml(record.notes)
                      : 'Complete orientation with lab technician to unlock.'
                  }
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </section>

    ${
      isTech
        ? `
          <section class="panel">
            <div class="panel-header">
              <h2>Student Safety Certification Roster</h2>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>ID &amp; Department</th>
                    <th>Active Clearances</th>
                    <th>Manage Tier</th>
                  </tr>
                </thead>
                <tbody>
                  ${state.roster
                    .filter((u) => u.role === 'student')
                    .map((u) => {
                      const active = (u.certifications ?? []).filter((c) => c.status === 'active');
                      return `
                        <tr>
                          <td><strong>${escapeHtml(u.name)}</strong><br><small>${escapeHtml(u.email)}</small></td>
                          <td>${escapeHtml(u.universityId)}<br><small>${escapeHtml(u.department)}</small></td>
                          <td>
                            ${
                              active.length
                                ? active
                                    .map((c) => `<span class="code-badge" style="margin: 2px; display: inline-block;">${escapeHtml(c.tierCode)}</span>`)
                                    .join('')
                                : '<span style="color: var(--ink-soft);">None yet</span>'
                            }
                          </td>
                          <td>
                            <button type="button" class="btn btn-secondary btn-sm manage-cert-btn" data-uid="${u.id}">Grant / Revoke</button>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>

          <section class="panel">
            <div class="panel-header">
              <h2>Instrument Status Controls</h2>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Instrument</th>
                    <th>Lab Room</th>
                    <th>Status</th>
                    <th>Update Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${state.instruments
                    .map(
                      (i) => `
                        <tr>
                          <td><span class="code-badge">${escapeHtml(i.code)}</span></td>
                          <td><strong>${escapeHtml(i.name)}</strong></td>
                          <td>${escapeHtml(i.labRoom)}</td>
                          <td><span class="status-badge status-${escapeHtml(i.status)}">${escapeHtml(i.status)}</span></td>
                          <td>
                            <select class="select inst-status-select" data-id="${i.id}" style="min-width: 140px;">
                              <option value="operational" ${i.status === 'operational' ? 'selected' : ''}>Operational</option>
                              <option value="maintenance" ${i.status === 'maintenance' ? 'selected' : ''}>Maintenance</option>
                              <option value="offline" ${i.status === 'offline' ? 'selected' : ''}>Offline</option>
                            </select>
                          </td>
                        </tr>
                      `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>
        `
        : ''
    }
  `;

  document.getElementById('add-instrument-btn')?.addEventListener('click', openAddInstrumentModal);

  root.querySelectorAll('.manage-cert-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const student = state.roster.find((u) => u.id === Number(btn.dataset.uid));
      if (!student) return;
      openModal({
        title: `Safety Certification — ${student.name}`,
        html: `
          <form id="cert-form" class="form-grid">
            <div id="cert-err" class="alert alert-error hidden"></div>
            <div class="field">
              <label for="cert-tier">Safety Tier</label>
              <select id="cert-tier" class="select">
                ${tierEntries
                  .map(([code, label]) => `<option value="${code}">${escapeHtml(label)}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label for="cert-status">Action</label>
              <select id="cert-status" class="select">
                <option value="active">Grant / Activate Clearance</option>
                <option value="revoked">Revoke Clearance</option>
              </select>
            </div>
            <div class="field">
              <label for="cert-notes">Verification Notes</label>
              <input id="cert-notes" type="text" class="input" placeholder="Safety checkout verified in lab" />
            </div>
            <button type="submit" class="btn btn-primary">Save Certification</button>
          </form>
        `,
        onMount: (m) => {
          m.querySelector('#cert-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              await api.upsertCertification({
                userId: student.id,
                tierCode: m.querySelector('#cert-tier').value,
                status: m.querySelector('#cert-status').value,
                notes: m.querySelector('#cert-notes').value.trim(),
              });
              closeModal();
              showToast(`Updated certification for ${student.name}.`, 'success');
              renderOperationsView();
            } catch (err) {
              const box = m.querySelector('#cert-err');
              box.textContent = err.message;
              box.classList.remove('hidden');
            }
          });
        },
      });
    });
  });

  root.querySelectorAll('.inst-status-select').forEach((sel) => {
    sel.addEventListener('change', async () => {
      try {
        await api.updateInstrument(Number(sel.dataset.id), { status: sel.value });
        showToast(`Instrument status updated to ${sel.value}.`, 'success');
        await loadCatalog();
        renderOperationsView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

function openAddInstrumentModal() {
  const tierEntries = Object.entries(state.meta.safetyTiers);
  openModal({
    title: 'Register New Lab Instrument',
    html: `
      <form id="add-inst-form" class="form-grid">
        <div id="add-inst-err" class="alert alert-error hidden"></div>
        <div class="form-row-2">
          <div class="field">
            <label for="inst-code">Instrument Code</label>
            <input id="inst-code" type="text" class="input" required placeholder="ECE-PWR-03" />
          </div>
          <div class="field">
            <label for="inst-category">Category</label>
            <select id="inst-category" class="select">
              ${state.meta.categories
                .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
                .join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="inst-name">Instrument Name</label>
          <input id="inst-name" type="text" class="input" required placeholder="Programmable Triple-Output DC Supply" />
        </div>
        <div class="form-row-2">
          <div class="field">
            <label for="inst-room">Lab Room</label>
            <input id="inst-room" type="text" class="input" required placeholder="Engineering Block B-204" />
          </div>
          <div class="field">
            <label for="inst-tier">Required Safety Tier</label>
            <select id="inst-tier" class="select">
              <option value="">Open Access (None)</option>
              ${tierEntries
                .map(([code, label]) => `<option value="${code}">${escapeHtml(label)}</option>`)
                .join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="inst-specs">Key Technical Specs</label>
          <input id="inst-specs" type="text" class="input" placeholder="0–30V 5A x2 + 6V 5A • SCPI USB/LAN" />
        </div>
        <div class="field">
          <label for="inst-desc">Description</label>
          <textarea id="inst-desc" class="textarea" required minlength="10" placeholder="Bench usage guidelines and accessories included..."></textarea>
        </div>
        <button type="submit" class="btn btn-primary">Add Instrument</button>
      </form>
    `,
    onMount: (m) => {
      m.querySelector('#add-inst-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = m.querySelector('#add-inst-err');
        errBox.classList.add('hidden');
        try {
          await api.createInstrument({
            code: m.querySelector('#inst-code').value.trim(),
            category: m.querySelector('#inst-category').value,
            name: m.querySelector('#inst-name').value.trim(),
            labRoom: m.querySelector('#inst-room').value.trim(),
            requiredTier: m.querySelector('#inst-tier').value || null,
            specs: m.querySelector('#inst-specs').value.trim(),
            description: m.querySelector('#inst-desc').value.trim(),
          });
          closeModal();
          showToast('Instrument added to catalog.', 'success');
          await loadCatalog();
          renderOperationsView();
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.remove('hidden');
        }
      });
    },
  });
}

function renderCurrentRoute() {
  if (state.route === 'catalog') {
    renderCatalogView();
  } else if (state.route === 'bookings') {
    renderBookingsView();
  } else if (state.route === 'faults') {
    renderFaultsView();
  } else if (state.route === 'operations') {
    renderOperationsView();
  }
}

async function bootstrap() {
  wireModalEvents();

  document.querySelectorAll('.nav-link').forEach((btn) => {
    btn.addEventListener('click', () => setRoute(btn.dataset.route));
  });

  document.getElementById('brand-home')?.addEventListener('click', (e) => {
    e.preventDefault();
    setRoute('catalog');
  });

  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const mobileDrawer = document.getElementById('mobile-nav-drawer');
  mobileToggle?.addEventListener('click', () => {
    const isHidden = mobileDrawer.classList.toggle('hidden');
    mobileToggle.setAttribute('aria-expanded', String(!isHidden));
  });

  window.addEventListener('hashchange', () => {
    const next = window.location.hash.replace('#', '');
    if (next && next !== state.route) setRoute(next);
  });

  try {
    const [metaRes, meRes, instRes] = await Promise.all([
      api.getMeta(),
      api.getMe(),
      api.listInstruments(),
    ]);
    state.meta = metaRes;
    state.user = meRes.user;
    state.instruments = instRes.instruments;
  } catch (err) {
    document.getElementById('app-root').innerHTML = `
      <div class="alert alert-error">Failed to load PulseLab workspace: ${escapeHtml(err.message)}</div>
    `;
    return;
  }

  renderTopbarUser();
  const initialHash = window.location.hash.replace('#', '');
  setRoute(initialHash || 'catalog');
}

bootstrap();
