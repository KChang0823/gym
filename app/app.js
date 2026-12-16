// CONFIGURATION
const DEFAULTS = {
  valuePerMinute: 1.2,
  monthlyCost: 988
};

const STORAGE_KEYS = {
  valuation: 'gymValuation',
  monthlyCost: 'gymMonthlyCost'
};

function readStoredNumber(key, fallback, min, max) {
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

const CONFIG = {
  gasWebhookUrl:
    'https://script.google.com/macros/s/AKfycbynZnMuPzKv8JBILf_WMoYLSqsB_a6owxUmkNl00cuKfKotIJE3j0ZFFz_ng8hQlcrh/exec',
  valuePerMinute: readStoredNumber(STORAGE_KEYS.valuation, DEFAULTS.valuePerMinute, 0.5, 3),
  monthlyCost: readStoredNumber(STORAGE_KEYS.monthlyCost, DEFAULTS.monthlyCost, 100, 20000),
  mockData: {
    totalMinutes: 420,
    visits: 6
  }
};

let currentData = null;

// DOM Elements
const elements = {
  dashboardMain: document.getElementById('dashboard-main'),
  periodLabel: document.getElementById('period-label'),
  rateButtonLabel: document.getElementById('rate-button-label'),
  totalMinutes: document.getElementById('total-minutes'),
  durationSummary: document.getElementById('duration-summary'),
  progressPercent: document.getElementById('progress-percent'),
  progressTrack: document.getElementById('progress-track'),
  timeProgress: document.getElementById('time-progress'),
  monthPaceMarker: document.getElementById('month-pace-marker'),
  tickHalf: document.getElementById('tick-half'),
  tickTarget: document.getElementById('tick-target'),
  goalStatus: document.getElementById('goal-status'),
  earnedValue: document.getElementById('earned-value'),
  valuationDesc: document.getElementById('valuation-desc'),
  visitCount: document.getElementById('visit-count'),
  visitUnit: document.getElementById('visit-unit'),
  paceDesc: document.getElementById('pace-desc'),
  avgSession: document.getElementById('avg-session'),
  costPerVisit: document.getElementById('cost-per-visit'),
  statusStrip: document.getElementById('status-strip'),
  statusMessage: document.getElementById('status-message'),
  btnRetry: document.getElementById('btn-retry'),
  btnPreviewMock: document.getElementById('btn-preview-mock'),
  // Modal Elements
  btnRoiSettings: document.getElementById('btn-roi-settings'),
  settingsModal: document.getElementById('settings-modal'),
  btnCloseModal: document.getElementById('btn-close-modal'),
  valuationSlider: document.getElementById('valuation-slider'),
  sliderValDisplay: document.getElementById('slider-val-display'),
  monthlyCostInput: document.getElementById('monthly-cost-input'),
  modalTargetPreview: document.getElementById('modal-target-preview'),
  btnResetDefaults: document.getElementById('btn-reset-defaults')
};

function getTargetMinutes(monthlyCost = CONFIG.monthlyCost, rate = CONFIG.valuePerMinute) {
  return Math.ceil(monthlyCost / rate);
}

function formatHoursMinutes(totalMinutes) {
  const mins = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hours}h ${String(rem).padStart(2, '0')}m`;
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Populate header calendar context and month-pace marker
 */
function renderCalendarContext() {
  const now = new Date();
  const year = now.getFullYear();
  const monthIndex = now.getMonth();
  const day = now.getDate();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthName = now.toLocaleString('en-US', { month: 'short' });
  const elapsedPct = Math.min(100, Math.max(0, (day / daysInMonth) * 100));

  elements.periodLabel.textContent = `${monthName} ${year} · Day ${day}/${daysInMonth}`;
  elements.monthPaceMarker.style.left = `${elapsedPct.toFixed(1)}%`;
  elements.monthPaceMarker.title = `Month elapsed: ${Math.round(elapsedPct)}% (Day ${day} of ${daysInMonth})`;

  return { day, daysInMonth, elapsedPct };
}

/**
 * Fetch monthly workout totals from GAS Web App
 */
async function fetchGymData() {
  if (!CONFIG.gasWebhookUrl) {
    return { ...CONFIG.mockData, isMock: true };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(CONFIG.gasWebhookUrl, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (data && data.error) throw new Error(data.error);

    return {
      totalMinutes: Number(data.totalMinutes) || 0,
      visits: Number(data.visits) || 0,
      isMock: false
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Animated number counter respecting prefers-reduced-motion
 */
function animateValue(element, start, end, duration) {
  if (prefersReducedMotion() || start === end) {
    element.textContent = Math.round(end).toLocaleString();
    return;
  }

  let startTimestamp = null;
  const step = (timestamp) => {
    if (!startTimestamp) startTimestamp = timestamp;
    const progress = Math.min((timestamp - startTimestamp) / duration, 1);
    const easeOutQuint = 1 - Math.pow(1 - progress, 5);
    const currentVal = Math.floor(easeOutQuint * (end - start) + start);

    element.textContent = currentVal.toLocaleString();
    if (progress < 1) {
      window.requestAnimationFrame(step);
    } else {
      element.textContent = Math.round(end).toLocaleString();
    }
  };
  window.requestAnimationFrame(step);
}

/**
 * Render dashboard metrics from loaded or cached data
 */
function renderDashboard(data, { animate = true } = {}) {
  const targetMinutes = getTargetMinutes();
  const earned = Math.floor(data.totalMinutes * CONFIG.valuePerMinute);
  const rawPercent = targetMinutes > 0 ? (data.totalMinutes / targetMinutes) * 100 : 0;
  const progressBarPct = Math.min(rawPercent, 100);
  const achieved = data.totalMinutes >= targetMinutes;

  const { day, elapsedPct } = renderCalendarContext();
  const elapsedRounded = Math.round(elapsedPct);
  elements.rateButtonLabel.textContent = `NT$${CONFIG.valuePerMinute.toFixed(1)}/min`;

  if (animate) {
    animateValue(elements.totalMinutes, 0, data.totalMinutes, 1400);
    animateValue(elements.earnedValue, 0, earned, 1500);
    animateValue(elements.visitCount, 0, data.visits, 1100);
  } else {
    elements.totalMinutes.textContent = data.totalMinutes.toLocaleString();
    elements.earnedValue.textContent = earned.toLocaleString();
    elements.visitCount.textContent = data.visits.toLocaleString();
  }

  elements.durationSummary.textContent = `${formatHoursMinutes(data.totalMinutes)} logged`;
  elements.visitUnit.textContent = data.visits === 1 ? 'visit' : 'visits';

  // Progress bar and ARIA values
  elements.progressTrack.setAttribute('aria-valuemax', String(targetMinutes));
  elements.progressTrack.setAttribute('aria-valuenow', String(data.totalMinutes));
  elements.tickHalf.textContent = Math.round(targetMinutes / 2).toLocaleString();
  elements.tickTarget.textContent = `${targetMinutes.toLocaleString()} min`;

  window.requestAnimationFrame(() => {
    elements.timeProgress.style.width = `${progressBarPct}%`;
  });

  if (achieved) {
    const surplusValue = Math.max(0, earned - CONFIG.monthlyCost);
    const surplusMinutes = data.totalMinutes - targetMinutes;
    elements.progressPercent.textContent = `${Math.round(rawPercent)}% of break-even (+${surplusMinutes.toLocaleString()} min) · ${elapsedRounded}% of month elapsed`;
    elements.progressPercent.classList.add('is-achieved');
    elements.goalStatus.textContent = `Break-even reached. NT$${surplusValue.toLocaleString()} net value surplus this month.`;
    elements.goalStatus.classList.add('is-achieved');
  } else {
    const remaining = Math.max(0, targetMinutes - data.totalMinutes);
    elements.progressPercent.textContent = `${Math.round(rawPercent)}% of break-even · ${elapsedRounded}% of month elapsed`;
    elements.progressPercent.classList.remove('is-achieved');
    elements.goalStatus.textContent = `${remaining.toLocaleString()} min remaining to break even on NT$${CONFIG.monthlyCost.toLocaleString()}/mo.`;
    elements.goalStatus.classList.remove('is-achieved');
  }

  elements.valuationDesc.textContent = `Cost basis: NT$${CONFIG.monthlyCost.toLocaleString()}/mo at NT$${CONFIG.valuePerMinute.toFixed(1)}/min.`;

  // Derived efficiency metrics
  const avgMins = data.visits > 0 ? Math.round(data.totalMinutes / data.visits) : 0;
  const costVisit = data.visits > 0 ? Math.round(CONFIG.monthlyCost / data.visits) : Math.round(CONFIG.monthlyCost);
  const weeklyPace = day > 0 ? ((data.visits / day) * 7).toFixed(1) : '0.0';

  elements.avgSession.textContent = data.visits > 0 ? `${avgMins} min` : '0 min';
  elements.costPerVisit.textContent = `NT$ ${costVisit.toLocaleString()}`;
  elements.paceDesc.textContent = data.visits > 0
    ? `Averaging ${weeklyPace} visits/week this month.`
    : 'No check-ins recorded yet this month.';
}

function showStatusStrip(message, { showRetry = true, showPreview = true } = {}) {
  elements.statusMessage.textContent = message;
  elements.btnRetry.hidden = !showRetry;
  elements.btnPreviewMock.hidden = !showPreview;
  elements.statusStrip.hidden = false;
}

function hideStatusStrip() {
  elements.statusStrip.hidden = true;
}

async function loadAndRender() {
  elements.dashboardMain.setAttribute('aria-busy', 'true');
  elements.goalStatus.textContent = 'Syncing monthly training log...';
  hideStatusStrip();

  try {
    const data = await fetchGymData();
    currentData = data;
    elements.dashboardMain.setAttribute('aria-busy', 'false');
    renderDashboard(data, { animate: true });
    if (data.isMock) {
      showStatusStrip('Showing sample preview data.', { showRetry: false, showPreview: false });
    }
  } catch (error) {
    console.error('Failed to fetch from GAS:', error);
    currentData = { totalMinutes: 0, visits: 0, isMock: false };
    elements.dashboardMain.setAttribute('aria-busy', 'false');
    renderDashboard(currentData, { animate: false });
    elements.goalStatus.textContent = 'Unable to sync training log.';
    showStatusStrip('Unable to reach Google Apps Script right now.', {
      showRetry: true,
      showPreview: true
    });
  }
}

/**
 * Top-layer dialog exit helper with fallback for browsers without overlay/discrete display transition
 */
let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

async function closeDialogSmoothly(dialog) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => window.setTimeout(resolve, 600))
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

function updateModalPreview() {
  const rate = Number.parseFloat(elements.valuationSlider.value) || DEFAULTS.valuePerMinute;
  const cost = Number.parseFloat(elements.monthlyCostInput.value) || DEFAULTS.monthlyCost;
  const target = getTargetMinutes(cost, rate);
  elements.sliderValDisplay.textContent = `NT$ ${rate.toFixed(1)}`;
  elements.modalTargetPreview.textContent = `${target.toLocaleString()} min (${formatHoursMinutes(target)})`;
}

function setupModal() {
  const dialog = elements.settingsModal;

  const syncInputsFromConfig = () => {
    elements.valuationSlider.value = String(CONFIG.valuePerMinute);
    elements.monthlyCostInput.value = String(CONFIG.monthlyCost);
    updateModalPreview();
  };

  syncInputsFromConfig();

  elements.btnRoiSettings.addEventListener('click', () => {
    syncInputsFromConfig();
    dialog.showModal();
  });

  elements.btnCloseModal.addEventListener('click', () => {
    closeDialogSmoothly(dialog);
  });

  // Intercept native cancel (Esc / closedby light-dismiss) so exit transition plays cleanly
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeDialogSmoothly(dialog);
  });

  // Fallback light-dismiss for browsers without closedby attribute (e.g., Safari)
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) {
        closeDialogSmoothly(dialog);
      }
    });
  }

  elements.valuationSlider.addEventListener('input', updateModalPreview);
  elements.monthlyCostInput.addEventListener('input', updateModalPreview);

  elements.btnResetDefaults.addEventListener('click', () => {
    elements.valuationSlider.value = String(DEFAULTS.valuePerMinute);
    elements.monthlyCostInput.value = String(DEFAULTS.monthlyCost);
    updateModalPreview();
  });

  dialog.addEventListener('close', () => {
    dialog.removeAttribute('data-closing');
    const nextRate = Number.parseFloat(elements.valuationSlider.value);
    const parsedCost = Number.parseFloat(elements.monthlyCostInput.value);
    const nextCost =
      Number.isFinite(parsedCost) && parsedCost >= 100 && parsedCost <= 20000
        ? Math.round(parsedCost)
        : CONFIG.monthlyCost;

    const changed = nextRate !== CONFIG.valuePerMinute || nextCost !== CONFIG.monthlyCost;
    if (changed) {
      CONFIG.valuePerMinute = nextRate;
      CONFIG.monthlyCost = nextCost;
      localStorage.setItem(STORAGE_KEYS.valuation, String(nextRate));
      localStorage.setItem(STORAGE_KEYS.monthlyCost, String(nextCost));

      if (currentData) {
        renderDashboard(currentData, { animate: false });
      }
    }
  });
}

function setupStatusActions() {
  elements.btnRetry.addEventListener('click', () => {
    loadAndRender();
  });

  elements.btnPreviewMock.addEventListener('click', () => {
    currentData = { ...CONFIG.mockData, isMock: true };
    elements.dashboardMain.setAttribute('aria-busy', 'false');
    renderDashboard(currentData, { animate: true });
    showStatusStrip('Previewing sample data (420 min, 6 visits).', {
      showRetry: true,
      showPreview: false
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  renderCalendarContext();
  setupModal();
  setupStatusActions();
  loadAndRender();
});
