export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function todayDateString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateTimeOptions(startHour = 8, endHour = 20) {
  const options = [];
  for (let h = startHour; h <= endHour; h++) {
    options.push(`${String(h).padStart(2, '0')}:00`);
    if (h < endHour) {
      options.push(`${String(h).padStart(2, '0')}:30`);
    }
  }
  return options;
}

export function formatStatusLabel(status) {
  return String(status ?? '').replace(/_/g, ' ');
}

export function showToast(message, type = 'info') {
  const region = document.getElementById('toast-region');
  if (!region) return;
  while (region.children.length >= 2) {
    region.firstElementChild?.remove();
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 2600);
}

const modalState = {
  onClose: null,
};

export function openModal({ title, html, onMount, onClose }) {
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');

  titleEl.textContent = title;
  bodyEl.innerHTML = html;
  modalState.onClose = onClose ?? null;
  backdrop.classList.remove('hidden');

  if (typeof onMount === 'function') {
    onMount(bodyEl);
  }

  const closeBtn = document.getElementById('modal-close-btn');
  closeBtn?.focus();
}

export function closeModal() {
  const backdrop = document.getElementById('modal-backdrop');
  const bodyEl = document.getElementById('modal-body');
  backdrop.classList.add('hidden');
  bodyEl.innerHTML = '';
  if (typeof modalState.onClose === 'function') {
    modalState.onClose();
  }
  modalState.onClose = null;
}

export function wireModalEvents() {
  const backdrop = document.getElementById('modal-backdrop');
  const closeBtn = document.getElementById('modal-close-btn');
  closeBtn?.addEventListener('click', closeModal);
  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) {
      closeModal();
    }
  });
}

export function renderBarRows(items, labelKey, valueKey) {
  const maxVal = Math.max(1, ...items.map((i) => Number(i[valueKey] ?? 0)));
  return items
    .map((item) => {
      const val = Number(item[valueKey] ?? 0);
      const pct = Math.round((val / maxVal) * 100);
      return `
        <div class="bar-row">
          <span>${escapeHtml(item[labelKey])}</span>
          <div class="bar-track" aria-hidden="true">
            <div class="bar-fill" style="width: ${pct}%"></div>
          </div>
          <strong>${val}</strong>
        </div>
      `;
    })
    .join('');
}
