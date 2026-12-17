import { TRANSLATIONS } from './i18n.js';

const STORAGE_KEY = 'tezpul_tj_state_v1';

const BASE_RATES_TO_TJS = {
  RUB: 0.1124,
  USD: 10.68,
  UZS: 0.00084,
  EUR: 11.56,
  TJS: 1,
};

const PRESETS = {
  RUB: [5000, 10000, 25000, 50000],
  USD: [50, 100, 300, 500],
  UZS: [500000, 1000000, 3000000, 5000000],
  EUR: [50, 100, 250, 500],
};

const DELIVERY_METHODS = [
  { id: 'korti_milli', titleKey: 'methodKortiMilli', descKey: 'methodKortiMilliDesc', feePct: 0, speedKey: 'speedInstant' },
  { id: 'wallet', titleKey: 'methodWallet', descKey: 'methodWalletDesc', feePct: 0, speedKey: 'speedInstant' },
  { id: 'bank_card', titleKey: 'methodBankCard', descKey: 'methodBankCardDesc', feePct: 1.0, speedKey: 'speedFast' },
  { id: 'cash', titleKey: 'methodCash', descKey: 'methodCashDesc', feePct: 0.5, speedKey: 'speedCash' },
];

const PARTNER_BANKS = [
  { name: 'Korti Milli', type: 'National Card • 0%', limit: '50,000 TJS', badge: 'Instant' },
  { name: 'Alif Bank / Alif Mobi', type: 'Wallet & Card • 0%', limit: '35,000 TJS', badge: 'Instant' },
  { name: 'Dushanbe City', type: 'Wallet & Card • 0%', limit: '40,000 TJS', badge: 'Instant' },
  { name: 'Eskhata Bank', type: 'Card & Cash Pickup', limit: '60,000 TJS', badge: '0–10 min' },
  { name: 'Spitamen Bank', type: 'Card & Cash Pickup', limit: '45,000 TJS', badge: '0–10 min' },
];

const DEFAULT_RECIPIENTS = [
  { id: 'rec-1', name: 'Rustam Karimov', account: '5058 2700 8412 9034', method: 'korti_milli' },
  { id: 'rec-2', name: 'Madina Rahmonova', account: '+992 93 512 44 10', method: 'wallet' },
  { id: 'rec-3', name: 'Dilshod Nazarov', account: '5058 2701 1190 4421', method: 'korti_milli' },
];

const DEFAULT_HISTORY = [
  {
    id: 'TP-849201',
    date: '2026-12-16 14:20',
    recipientName: 'Rustam Karimov',
    recipientAccount: '5058 2700 8412 9034',
    senderCard: '2200 7001 •••• 4812',
    sendAmount: 15000,
    sendCurrency: 'RUB',
    receiveAmount: 1686.0,
    receiveCurrency: 'TJS',
    rate: 0.1124,
    feeAmount: 0,
    totalPay: 15000,
    method: 'korti_milli',
    status: 'completed',
    note: 'Oila uchun',
  },
  {
    id: 'TP-848715',
    date: '2026-12-14 09:45',
    recipientName: 'Madina Rahmonova',
    recipientAccount: '+992 93 512 44 10',
    senderCard: '2200 7001 •••• 4812',
    sendAmount: 100,
    sendCurrency: 'USD',
    receiveAmount: 1068.0,
    receiveCurrency: 'TJS',
    rate: 10.68,
    feeAmount: 0,
    totalPay: 100,
    method: 'wallet',
    status: 'completed',
    note: '',
  },
];

let state = loadState();
let deferredInstallPrompt = null;
let activeReceiptId = null;

function defaultState() {
  return {
    lang: 'uz',
    theme: 'light',
    notifications: true,
    pinEnabled: false,
    sendCurrency: 'RUB',
    receiveCurrency: 'TJS',
    sendAmount: 10000,
    method: 'korti_milli',
    ratesJitter: 0,
    recipients: [...DEFAULT_RECIPIENTS],
    history: [...DEFAULT_HISTORY],
    historyFilter: 'all',
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return { ...defaultState(), ...parsed };
  } catch {
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function t(key) {
  return TRANSLATIONS[state.lang]?.[key] ?? TRANSLATIONS.uz[key] ?? key;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getEffectiveRate(from, to) {
  const fromTjs = BASE_RATES_TO_TJS[from] * (1 + state.ratesJitter);
  const toTjs = BASE_RATES_TO_TJS[to] * (1 + state.ratesJitter);
  return fromTjs / toTjs;
}

function formatNum(value, decimals = 2) {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function detectProvider(account) {
  const clean = account.replace(/\s+/g, '');
  if (!clean) return '';
  if (clean.startsWith('+992') || clean.startsWith('992')) return '🇹🇯 Alif / Dushanbe City (+992)';
  if (clean.startsWith('5058') || clean.startsWith('9762')) return '🇹🇯 Korti Milli';
  if (clean.startsWith('4')) return '💳 Visa Tajikistan';
  if (clean.startsWith('5')) return '💳 Mastercard Tajikistan';
  return '🏦 Bank / Wallet TJ';
}

function getInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'TJ';
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  const toggle = document.getElementById('settingsThemeToggle');
  if (toggle) toggle.checked = state.theme === 'dark';
}

function applyTranslations() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
    const key = el.getAttribute('data-i18n-ph');
    el.setAttribute('placeholder', t(key));
  });
  document.getElementById('langSelect').value = state.lang;
  document.getElementById('settingsLangSelect').value = state.lang;
}

function renderPresets() {
  const container = document.getElementById('presetChips');
  const list = PRESETS[state.sendCurrency] || PRESETS.RUB;
  container.innerHTML = '';
  for (const amt of list) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-chip';
    btn.textContent = amt >= 1000000 ? `${amt / 1000000}M` : amt >= 1000 ? `${amt / 1000}k` : String(amt);
    btn.addEventListener('click', () => {
      state.sendAmount = amt;
      document.getElementById('sendAmountInput').value = amt;
      updateCalculator('send');
      saveState();
    });
    container.appendChild(btn);
  }
}

function renderMethods() {
  const container = document.getElementById('methodList');
  container.innerHTML = '';
  for (const m of DELIVERY_METHODS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `method-card${state.method === m.id ? ' active' : ''}`;
    btn.innerHTML = `<span class="m-title">${escapeHtml(t(m.titleKey))}</span><span class="m-desc">${escapeHtml(t(m.descKey))}</span>`;
    btn.addEventListener('click', () => {
      state.method = m.id;
      renderMethods();
      updateCalculator('send');
      saveState();
    });
    container.appendChild(btn);
  }
}

function updateCalculator(source = 'send') {
  const sendInput = document.getElementById('sendAmountInput');
  const receiveInput = document.getElementById('receiveAmountInput');
  const rate = getEffectiveRate(state.sendCurrency, state.receiveCurrency);
  const methodObj = DELIVERY_METHODS.find((m) => m.id === state.method) || DELIVERY_METHODS[0];

  if (source === 'receive') {
    const recVal = parseFloat(receiveInput.value) || 0;
    state.sendAmount = recVal > 0 ? +(recVal / rate).toFixed(2) : 0;
    sendInput.value = state.sendAmount || '';
  } else {
    state.sendAmount = Math.max(0, parseFloat(sendInput.value) || 0);
    const recVal = state.sendAmount * rate;
    receiveInput.value = recVal > 0 ? recVal.toFixed(2) : '';
  }

  const feeAmount = +(state.sendAmount * (methodObj.feePct / 100)).toFixed(2);
  const totalPay = +(state.sendAmount + feeAmount).toFixed(2);

  const unitRate = rate >= 0.01 ? rate.toFixed(4) : rate.toFixed(6);
  document.getElementById('calcRateChip').textContent = `1 ${state.sendCurrency} = ${unitRate} ${state.receiveCurrency}`;
  document.getElementById('heroRateValue').textContent = `1000 RUB = ${formatNum(1000 * getEffectiveRate('RUB', 'TJS'))} TJS`;
  document.getElementById('summaryRate').textContent = `1 ${state.sendCurrency} = ${unitRate} ${state.receiveCurrency}`;
  document.getElementById('summaryFee').textContent =
    methodObj.feePct === 0 ? t('feeFree') : `${formatNum(feeAmount)} ${state.sendCurrency} (${methodObj.feePct}%)`;
  document.getElementById('summarySpeed').textContent = t(methodObj.speedKey);
  document.getElementById('summaryTotal').textContent = `${formatNum(totalPay)} ${state.sendCurrency}`;
}

function renderQuickRecipients() {
  const row = document.getElementById('quickRecipientsRow');
  row.innerHTML = '';
  for (const rec of state.recipients) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quick-pill';
    btn.innerHTML = `
      <span class="avatar">${escapeHtml(getInitials(rec.name))}</span>
      <span class="q-name">${escapeHtml(rec.name)}</span>
      <span class="q-sub">${escapeHtml(rec.account.slice(-7))}</span>
    `;
    btn.addEventListener('click', () => openSendModal(rec));
    row.appendChild(btn);
  }
}

function renderRatesTab() {
  const list = document.getElementById('ratesList');
  list.innerHTML = '';
  const pairs = [
    { code: 'RUB', flag: '🇷🇺', name: 'Russian Ruble', unit: 1000 },
    { code: 'USD', flag: '🇺🇸', name: 'US Dollar', unit: 1 },
    { code: 'UZS', flag: '🇺🇿', name: 'Uzbek Som', unit: 100000 },
    { code: 'EUR', flag: '🇪🇺', name: 'Euro', unit: 1 },
  ];
  for (const p of pairs) {
    const converted = p.unit * getEffectiveRate(p.code, 'TJS');
    const card = document.createElement('div');
    card.className = 'list-card';
    card.innerHTML = `
      <div class="list-card-left">
        <span style="font-size:24px">${p.flag}</span>
        <div>
          <p class="list-card-title">${p.unit} ${p.code} → TJS</p>
          <p class="list-card-sub">${escapeHtml(p.name)}</p>
        </div>
      </div>
      <div class="list-card-right">
        <strong>${formatNum(converted)} TJS</strong>
        <p class="list-card-sub" style="color:var(--success)">● Live ref</p>
      </div>
    `;
    list.appendChild(card);
  }

  const banks = document.getElementById('banksList');
  banks.innerHTML = '';
  for (const b of PARTNER_BANKS) {
    const card = document.createElement('div');
    card.className = 'list-card';
    card.innerHTML = `
      <div>
        <p class="list-card-title">${escapeHtml(b.name)}</p>
        <p class="list-card-sub">${escapeHtml(b.type)} • ${escapeHtml(t('bankLimit'))}: ${escapeHtml(b.limit)}</p>
      </div>
      <span class="badge badge-success">${escapeHtml(b.badge)}</span>
    `;
    banks.appendChild(card);
  }
}

function renderRecipientsTab() {
  const query = (document.getElementById('recipientSearchInput').value || '').trim().toLowerCase();
  const list = document.getElementById('recipientsList');
  const filtered = state.recipients.filter(
    (r) => r.name.toLowerCase().includes(query) || r.account.toLowerCase().includes(query)
  );
  list.innerHTML = '';
  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">${escapeHtml(t('noRecipients'))}</div>`;
    return;
  }
  for (const rec of filtered) {
    const card = document.createElement('div');
    card.className = 'list-card';
    card.innerHTML = `
      <div class="list-card-left">
        <span class="avatar" style="margin:0">${escapeHtml(getInitials(rec.name))}</span>
        <div>
          <p class="list-card-title">${escapeHtml(rec.name)}</p>
          <p class="list-card-sub">${escapeHtml(rec.account)}</p>
          <p class="list-card-sub">${escapeHtml(detectProvider(rec.account))}</p>
        </div>
      </div>
      <div class="list-card-right">
        <button class="btn btn-primary btn-sm send-rec-btn" type="button">${escapeHtml(t('sendAgain'))}</button>
        <div class="rec-actions">
          <button class="btn-link edit-rec-btn" type="button">${escapeHtml(t('editRecipient'))}</button>
          <button class="btn-link del-rec-btn" style="color:var(--danger)" type="button">${escapeHtml(t('deleteRecipient'))}</button>
        </div>
      </div>
    `;
    card.querySelector('.send-rec-btn').addEventListener('click', () => openSendModal(rec));
    card.querySelector('.edit-rec-btn').addEventListener('click', () => openRecipientModal(rec));
    card.querySelector('.del-rec-btn').addEventListener('click', () => {
      state.recipients = state.recipients.filter((r) => r.id !== rec.id);
      saveState();
      renderRecipientsTab();
      renderQuickRecipients();
    });
    list.appendChild(card);
  }
}

function renderHistoryTab() {
  const list = document.getElementById('historyList');
  const filtered = state.history.filter((h) =>
    state.historyFilter === 'all' ? true : h.status === state.historyFilter
  );
  list.innerHTML = '';
  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">${escapeHtml(t('noHistory'))}</div>`;
    return;
  }
  for (const tx of filtered) {
    const statusText = tx.status === 'completed' ? t('statusCompleted') : t('statusProcessing');
    const badgeClass = tx.status === 'completed' ? 'badge-success' : 'badge-warning';
    const card = document.createElement('div');
    card.className = 'list-card';
    card.style.cursor = 'pointer';
    card.innerHTML = `
      <div class="list-card-left">
        <span class="avatar" style="margin:0">${escapeHtml(getInitials(tx.recipientName))}</span>
        <div>
          <p class="list-card-title">${escapeHtml(tx.recipientName)}</p>
          <p class="list-card-sub">${escapeHtml(tx.date)} • ${escapeHtml(tx.id)}</p>
        </div>
      </div>
      <div class="list-card-right">
        <strong>+${formatNum(tx.receiveAmount)} ${escapeHtml(tx.receiveCurrency)}</strong>
        <p class="list-card-sub">-${formatNum(tx.totalPay)} ${escapeHtml(tx.sendCurrency)}</p>
        <span class="badge ${badgeClass}">${escapeHtml(statusText)}</span>
      </div>
    `;
    card.addEventListener('click', () => openReceiptModal(tx));
    list.appendChild(card);
  }
}

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function openSendModal(prefillRec = null) {
  if (state.sendAmount <= 0) {
    showToast(t('validationError'));
    return;
  }
  if (prefillRec?.method) {
    state.method = prefillRec.method;
    renderMethods();
    updateCalculator('send');
  }
  const recAmount = parseFloat(document.getElementById('receiveAmountInput').value) || 0;
  document.getElementById('modalTransferBadge').textContent =
    `${formatNum(state.sendAmount)} ${state.sendCurrency} → ${formatNum(recAmount)} ${state.receiveCurrency}`;
  document.getElementById('txRecipientName').value = prefillRec ? prefillRec.name : '';
  document.getElementById('txRecipientAccount').value = prefillRec ? prefillRec.account : '';
  document.getElementById('txNote').value = '';
  document.getElementById('providerBadge').textContent = prefillRec
    ? `${t('detectedProvider')}: ${detectProvider(prefillRec.account)}`
    : '';
  openModal('sendModal');
}

function openRecipientModal(rec = null) {
  document.getElementById('editRecipientId').value = rec ? rec.id : '';
  document.getElementById('recipientModalTitle').textContent = rec ? t('editRecipient') : t('addRecipient');
  document.getElementById('recNameInput').value = rec ? rec.name : '';
  document.getElementById('recAccountInput').value = rec ? rec.account : '';
  openModal('recipientModal');
}

function openReceiptModal(tx) {
  activeReceiptId = tx.id;
  const methodObj = DELIVERY_METHODS.find((m) => m.id === tx.method) || DELIVERY_METHODS[0];
  document.getElementById('receiptBody').innerHTML = `
    <div class="receipt-box">
      <div class="receipt-amount-hero">
        <span class="badge badge-success">${escapeHtml(t('statusCompleted'))}</span>
        <strong>+${formatNum(tx.receiveAmount)} ${escapeHtml(tx.receiveCurrency)}</strong>
        <span class="muted-text">${formatNum(tx.totalPay)} ${escapeHtml(tx.sendCurrency)}</span>
      </div>
      <div class="receipt-row"><span>${escapeHtml(t('receiptId'))}</span><strong>${escapeHtml(tx.id)}</strong></div>
      <div class="receipt-row"><span>${escapeHtml(t('receiptDate'))}</span><strong>${escapeHtml(tx.date)}</strong></div>
      <div class="receipt-row"><span>${escapeHtml(t('receiptTo'))}</span><strong>${escapeHtml(tx.recipientName)}</strong></div>
      <div class="receipt-row"><span>${escapeHtml(t('receiptAccount'))}</span><strong>${escapeHtml(tx.recipientAccount)}</strong></div>
      <div class="receipt-row"><span>${escapeHtml(t('receiptFrom'))}</span><strong>${escapeHtml(tx.senderCard)}</strong></div>
      <div class="receipt-row"><span>${escapeHtml(t('receiptMethod'))}</span><strong>${escapeHtml(t(methodObj.titleKey))}</strong></div>
      <div class="receipt-row"><span>${escapeHtml(t('summaryRate'))}</span><strong>1 ${tx.sendCurrency} = ${tx.rate.toFixed(4)} ${tx.receiveCurrency}</strong></div>
      ${tx.note ? `<div class="receipt-row"><span>${escapeHtml(t('noteLabel'))}</span><strong>${escapeHtml(tx.note)}</strong></div>` : ''}
    </div>
  `;
  openModal('receiptModal');
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
  document.getElementById(`tab-${tabName}`).classList.add('active');
  document.querySelector(`.nav-item[data-tab="${tabName}"]`).classList.add('active');
}

function bindEvents() {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('sendAmountInput').addEventListener('input', () => {
    updateCalculator('send');
    saveState();
  });
  document.getElementById('receiveAmountInput').addEventListener('input', () => {
    updateCalculator('receive');
    saveState();
  });
  document.getElementById('sendCurrencySelect').addEventListener('change', (e) => {
    state.sendCurrency = e.target.value;
    renderPresets();
    updateCalculator('send');
    saveState();
  });
  document.getElementById('receiveCurrencySelect').addEventListener('change', (e) => {
    state.receiveCurrency = e.target.value;
    updateCalculator('send');
    saveState();
  });

  document.getElementById('continueSendBtn').addEventListener('click', () => openSendModal());
  document.getElementById('quickAddRecipientBtn').addEventListener('click', () => openRecipientModal());
  document.getElementById('addRecipientTabBtn').addEventListener('click', () => openRecipientModal());
  document.getElementById('recipientSearchInput').addEventListener('input', renderRecipientsTab);

  document.getElementById('txRecipientAccount').addEventListener('input', (e) => {
    const detected = detectProvider(e.target.value);
    document.getElementById('providerBadge').textContent = detected ? `${t('detectedProvider')}: ${detected}` : '';
  });

  document.getElementById('confirmPayBtn').addEventListener('click', () => {
    const name = document.getElementById('txRecipientName').value.trim();
    const account = document.getElementById('txRecipientAccount').value.trim();
    const senderCardRaw = document.getElementById('txSenderCard').value.trim() || '2200 7001 •••• 4812';
    const note = document.getElementById('txNote').value.trim();
    const shouldSave = document.getElementById('txSaveRecipient').checked;

    if (!name || account.length < 7 || state.sendAmount <= 0) {
      showToast(t('validationError'));
      return;
    }

    const rate = getEffectiveRate(state.sendCurrency, state.receiveCurrency);
    const methodObj = DELIVERY_METHODS.find((m) => m.id === state.method) || DELIVERY_METHODS[0];
    const feeAmount = +(state.sendAmount * (methodObj.feePct / 100)).toFixed(2);
    const totalPay = +(state.sendAmount + feeAmount).toFixed(2);
    const receiveAmount = +(state.sendAmount * rate).toFixed(2);
    const now = new Date();
    const dateStr = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;

    const maskedSender = senderCardRaw.length > 8
      ? `${senderCardRaw.slice(0, 4)} •••• ${senderCardRaw.slice(-4)}`
      : senderCardRaw;

    const tx = {
      id: `TP-${Math.floor(100000 + Math.random() * 900000)}`,
      date: dateStr,
      recipientName: name,
      recipientAccount: account,
      senderCard: maskedSender,
      sendAmount: state.sendAmount,
      sendCurrency: state.sendCurrency,
      receiveAmount,
      receiveCurrency: state.receiveCurrency,
      rate,
      feeAmount,
      totalPay,
      method: state.method,
      status: 'completed',
      note,
    };

    state.history.unshift(tx);
    if (shouldSave && !state.recipients.some((r) => r.account === account)) {
      state.recipients.unshift({
        id: `rec-${Date.now()}`,
        name,
        account,
        method: state.method,
      });
    }
    saveState();
    closeModal('sendModal');
    renderQuickRecipients();
    renderRecipientsTab();
    renderHistoryTab();
    showToast(t('transferSuccess'));
    openReceiptModal(tx);
  });

  document.getElementById('saveRecipientBtn').addEventListener('click', () => {
    const id = document.getElementById('editRecipientId').value;
    const name = document.getElementById('recNameInput').value.trim();
    const account = document.getElementById('recAccountInput').value.trim();
    if (!name || account.length < 7) {
      showToast(t('validationError'));
      return;
    }
    if (id) {
      const target = state.recipients.find((r) => r.id === id);
      if (target) {
        target.name = name;
        target.account = account;
      }
    } else {
      state.recipients.unshift({ id: `rec-${Date.now()}`, name, account, method: state.method });
    }
    saveState();
    closeModal('recipientModal');
    renderQuickRecipients();
    renderRecipientsTab();
  });

  document.getElementById('copyReceiptBtn').addEventListener('click', async () => {
    const tx = state.history.find((h) => h.id === activeReceiptId);
    if (!tx) return;
    const text = `TezPul Receipt #${tx.id}\nDate: ${tx.date}\nTo: ${tx.recipientName} (${tx.recipientAccount})\nSent: ${tx.totalPay} ${tx.sendCurrency}\nReceived: ${tx.receiveAmount} ${tx.receiveCurrency}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast(t('receiptCopied'));
    } catch {
      showToast(text);
    }
  });

  document.querySelectorAll('#historyFilterChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#historyFilterChips .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.historyFilter = chip.dataset.filter;
      renderHistoryTab();
    });
  });

  document.getElementById('refreshRatesBtn').addEventListener('click', () => {
    state.ratesJitter = (Math.random() - 0.5) * 0.008;
    saveState();
    renderRatesTab();
    updateCalculator('send');
    showToast(t('ratesUpdated'));
  });

  const handleLangChange = (lang) => {
    state.lang = lang;
    saveState();
    applyTranslations();
    renderMethods();
    updateCalculator('send');
    renderRatesTab();
    renderRecipientsTab();
    renderHistoryTab();
  };
  document.getElementById('langSelect').addEventListener('change', (e) => handleLangChange(e.target.value));
  document.getElementById('settingsLangSelect').addEventListener('change', (e) => handleLangChange(e.target.value));

  const toggleTheme = () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyTheme();
  };
  document.getElementById('themeToggleBtn').addEventListener('click', toggleTheme);
  document.getElementById('settingsThemeToggle').addEventListener('change', toggleTheme);

  document.getElementById('settingsNotifToggle').addEventListener('change', (e) => {
    state.notifications = e.target.checked;
    saveState();
  });

  document.getElementById('settingsPinToggle').addEventListener('change', (e) => {
    state.pinEnabled = e.target.checked;
    saveState();
  });

  document.getElementById('pinUnlockBtn').addEventListener('click', () => {
    const val = document.getElementById('pinInput').value.trim();
    if (val === '1234') {
      document.getElementById('pinOverlay').classList.add('hidden');
      document.getElementById('pinError').classList.add('hidden');
    } else {
      document.getElementById('pinError').classList.remove('hidden');
    }
  });

  document.getElementById('installPwaBtn').addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      showToast(t('pwaInstalled'));
    } else {
      showToast(t('pwaIosHint'));
    }
  });

  document.getElementById('apkGuideBtn').addEventListener('click', () => openModal('apkModal'));

  document.getElementById('resetDemoBtn').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    state = defaultState();
    saveState();
    initUI();
    showToast('OK');
  });

  document.querySelectorAll('.close-modal').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });
}

function initUI() {
  document.getElementById('sendCurrencySelect').value = state.sendCurrency;
  document.getElementById('receiveCurrencySelect').value = state.receiveCurrency;
  document.getElementById('sendAmountInput').value = state.sendAmount;
  document.getElementById('settingsNotifToggle').checked = state.notifications;
  document.getElementById('settingsPinToggle').checked = state.pinEnabled;
  if (state.pinEnabled) {
    document.getElementById('pinOverlay').classList.remove('hidden');
  }
  applyTheme();
  applyTranslations();
  renderPresets();
  renderMethods();
  updateCalculator('send');
  renderQuickRecipients();
  renderRatesTab();
  renderRecipientsTab();
  renderHistoryTab();
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

bindEvents();
initUI();
