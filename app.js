// --- Domain Lock: Solo se ejecuta en GitHub Pages autorizado ---
const dominiosPermitidos = ['wold-marketplaces.github.io', 'estev1000.github.io'];
const dominioActual = window.location.hostname;

if (!dominiosPermitidos.includes(dominioActual) && dominioActual !== 'localhost' && dominioActual !== '127.0.0.1' && dominioActual !== '') {
    document.body.innerHTML = `
        <div style="font-family: sans-serif; padding-top: 20%; background-color: #111; color: white; height: 100vh; margin: 0; text-align: center;">
            <h1 style="color: #ff4444;">Acceso Denegado</h1>
            <p>Esta aplicacion no tiene licencia para ejecutarse en este servidor.</p>
        </div>
    `;
    throw new Error('Ejecucion no autorizada.');
}
// --- State Management ---
let products = [];
let cart = [];
let sales = [];
let clients = [];
let cashClosures = [];
let balanzaMode = JSON.parse(localStorage.getItem('balanza_mode') || 'false');
let surchargeConfig = JSON.parse(localStorage.getItem('kiosco_surcharge_config') || '{"cash":0,"transfer":0,"mercadopago":0,"tarjeta":0,"credit":0}');
let clientHistoryCurrentId = null;
let labelConfig = null;
let labelSelection = {};

// --- Etiquetas: formatos de papel ---
const LABEL_PRESETS = {
    '50x30': { label: '50 x 30 mm  (estándar kiosco)', w: 50, h: 30 },
    '38x25': { label: '38 x 25 mm  (compacta)', w: 38, h: 25 },
    '33x20': { label: '33 x 20 mm  (mínima)', w: 33, h: 20 },
    '29x21': { label: '29 x 21 mm  (Dymo-like)', w: 29, h: 21 },
    '70x50': { label: '70 x 50 mm  (grande)', w: 70, h: 50 },
    '100x50': { label: '100 x 50 mm  (super grande)', w: 100, h: 50 },
    'custom': { label: 'Personalizado (mm libres)', w: 50, h: 30 }
};

const DEFAULT_LABEL_CONFIG = {
    preset: '50x30',
    widthMm: 50,
    heightMm: 30,
    mode: 'roll',
    sheetColumns: 2,
    showBarcode: true,
    showCategory: true,
    showDate: true,
    priceStyle: 'big',
    storeName: ''
};

// --- Redondeo y Bonificación ---
function toggleRounding() {
    const toggle = document.getElementById('rounding-toggle');
    const body = document.getElementById('rounding-body');
    body.style.display = toggle.checked ? 'block' : 'none';
    if (!toggle.checked) {
        document.getElementById('rounding-display').innerText = '$0.00';
    }
    recalcTotal();
}

function toggleBonification() {
    const toggle = document.getElementById('bonification-toggle');
    const body = document.getElementById('bonification-body');
    body.style.display = toggle.checked ? 'block' : 'none';
    if (!toggle.checked) {
        document.getElementById('bonification-display').innerText = '-$0.00';
    }
    recalcTotal();
}

function calcRounding(amount, mode, multiple) {
    if (amount <= 0) return 0;
    const remainder = amount % multiple;
    if (remainder === 0) return 0;
    switch (mode) {
        case 'up': return multiple - remainder;
        case 'down': return -remainder;
        case 'nearest': return remainder >= multiple / 2 ? multiple - remainder : -remainder;
        default: return 0;
    }
}

function recalcTotal() {
    const subtotalEl = document.getElementById('subtotal-display');
    const totalEl = document.getElementById('total-display');
    if (!subtotalEl || !totalEl) return;

    const subtotal = parseFloat(subtotalEl.innerText.replace('$', '').replace(',', '')) || 0;
    let total = subtotal;

    // Redondeo
    const roundingToggle = document.getElementById('rounding-toggle');
    if (roundingToggle && roundingToggle.checked) {
        const mode = document.getElementById('rounding-mode').value;
        const multiple = parseInt(document.getElementById('rounding-multiple').value);
        const roundingAmt = calcRounding(subtotal, mode, multiple);
        total += roundingAmt;
        const roundingDisplay = document.getElementById('rounding-display');
        if (roundingDisplay) {
            roundingDisplay.innerText = (roundingAmt >= 0 ? '+' : '') + formatMoney(roundingAmt);
            roundingDisplay.style.color = roundingAmt >= 0 ? '#fbbf24' : '#f87171';
        }
    }

    // Bonificación
    const bonificationToggle = document.getElementById('bonification-toggle');
    if (bonificationToggle && bonificationToggle.checked) {
        const type = document.getElementById('bonification-type').value;
        const value = parseFloat(document.getElementById('bonification-value').value) || 0;
        let discount = 0;
        if (type === 'fixed') {
            discount = Math.min(value, total);
        } else {
            discount = Math.min(total * (value / 100), total);
        }
        total -= discount;
        const bonificationDisplay = document.getElementById('bonification-display');
        if (bonificationDisplay) {
            bonificationDisplay.innerText = '-' + formatMoney(discount);
        }
    }

    if (total < 0) total = 0;
    totalEl.innerText = formatMoney(total);

    // Actualizar mobile
    const mobileTotal = document.getElementById('mobile-cart-total');
    if (mobileTotal) mobileTotal.innerText = formatMoney(total);
}

function getRoundingData() {
    const toggle = document.getElementById('rounding-toggle');
    if (!toggle || !toggle.checked) return null;
    const mode = document.getElementById('rounding-mode').value;
    const multiple = parseInt(document.getElementById('rounding-multiple').value);
    const subtotal = parseFloat(document.getElementById('subtotal-display').innerText.replace('$', '').replace(',', '')) || 0;
    const amount = calcRounding(subtotal, mode, multiple);
    return { mode, multiple, amount };
}

function getBonificationData() {
    const toggle = document.getElementById('bonification-toggle');
    if (!toggle || !toggle.checked) return null;
    const type = document.getElementById('bonification-type').value;
    const value = parseFloat(document.getElementById('bonification-value').value) || 0;
    const subtotal = parseFloat(document.getElementById('subtotal-display').innerText.replace('$', '').replace(',', '')) || 0;
    let discount = 0;
    if (type === 'fixed') {
        discount = Math.min(value, subtotal);
    } else {
        discount = Math.min(subtotal * (value / 100), subtotal);
    }
    return { type, value, discount };
}

function clearAdjustments() {
    const roundingToggle = document.getElementById('rounding-toggle');
    const bonificationToggle = document.getElementById('bonification-toggle');
    if (roundingToggle) {
        roundingToggle.checked = false;
        document.getElementById('rounding-body').style.display = 'none';
        document.getElementById('rounding-display').innerText = '$0.00';
    }
    if (bonificationToggle) {
        bonificationToggle.checked = false;
        document.getElementById('bonification-body').style.display = 'none';
        document.getElementById('bonification-display').innerText = '-$0.00';
        document.getElementById('bonification-value').value = '0';
    }
}

function getUnpaidCredits(clientId) {
    return sales.filter(s => s.clientId == clientId && s.paymentMethod === 'credit' && s.status !== 'paid');
}

function getClientComputedDebt(clientId) {
    const unpaid = getUnpaidCredits(clientId);
    let total = 0;
    unpaid.forEach(s => {
        const paid = getPaidAmountForCreditSale(s.id);
        total += (s.total || 0) - paid;
    });
    return Math.max(0, total);
}

function isPosActive() {
    const posSection = document.getElementById('pos');
    return !!posSection && posSection.classList.contains('active-section');
}

// --- Cash Closure Logic ---
function initCashClosureDate() {
    const dateInput = document.getElementById('closure-date');
    if (!dateInput) return;
    if (!dateInput.value) {
        dateInput.value = todayStr();
    }
}

function getSelectedClosureDateStr() {
    const dateInput = document.getElementById('closure-date');
    if (!dateInput || !dateInput.value) {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        return y + '-' + m + '-' + d;
    }
    return dateInput.value;
}

function isDayClosed(dateStr) {
    return cashClosures.some(c => c.date === dateStr);
}

function getClosureByDate(dateStr) {
    return cashClosures.find(c => c.date === dateStr) || null;
}

// --- Costo y Ganancia en Ventas ---
function getSaleItemCost(cartItem) {
    if (!cartItem) return undefined;
    if (cartItem.isWeightItem) {
        return (cartItem.costKg && cartItem.costKg > 0 && cartItem.kg > 0)
            ? cartItem.kg * cartItem.costKg
            : undefined;
    }
    return (cartItem.cost && cartItem.cost > 0) ? cartItem.cost * cartItem.qty : undefined;
}

function getSaleProfit(sale) {
    if (!sale || !Array.isArray(sale.items)) return null;
    let hasCostData = false;
    let profit = 0;
    sale.items.forEach(i => {
        if (typeof i.unitCost === 'number') {
            hasCostData = true;
            profit += (i.price - i.unitCost) * i.qty;
        }
    });
    return hasCostData ? profit : null;
}

function computeDailySummary(dateStr) {
    const daySales = sales.filter(s => s.date === dateStr);
    const count = daySales.length;
    const total = daySales.reduce((sum, s) => sum + (s.total || 0), 0);

    const sumByMethod = (method) => daySales.filter(s => s.paymentMethod === method && !s.isDebtPayment).reduce((sum, s) => sum + (s.total || 0), 0);
    const sumDebtByMethod = (method) => daySales.filter(s => s.isDebtPayment && s.paymentMethod === method).reduce((sum, s) => sum + (s.total || 0), 0);

    let cash = sumByMethod('cash');
    let transfer = sumByMethod('transfer');
    let credit = sumByMethod('credit');
    let mercadopago = sumByMethod('mercadopago');
    let tarjeta = sumByMethod('tarjeta');

    const splitSales = daySales.filter(s => s.paymentMethod === 'split' && s.paymentMethods);
    splitSales.forEach(s => {
        s.paymentMethods.forEach(pm => {
            const amt = pm.totalWithSurcharge || pm.amount || 0;
            if (pm.method === 'cash') cash += amt;
            else if (pm.method === 'transfer') transfer += amt;
            else if (pm.method === 'mercadopago') mercadopago += amt;
            else if (pm.method === 'tarjeta') tarjeta += amt;
            else if (pm.method === 'credit') credit += amt;
        });
    });

    const debtCash = sumDebtByMethod('cash');
    const debtTransfer = sumDebtByMethod('transfer');
    const debtMercadopago = sumDebtByMethod('mercadopago');
    const debtTarjeta = sumDebtByMethod('tarjeta');

    const debtPayment = debtCash + debtTransfer + debtMercadopago + debtTarjeta;
    const cashExpected = cash + debtCash;

    const profit = daySales.filter(s => !s.isDebtPayment).reduce((sum, s) => {
        const p = getSaleProfit(s);
        return sum + (p || 0);
    }, 0);

    return { count, total, cash: cash + debtCash, transfer: transfer + debtTransfer, credit, debtPayment, mercadopago: mercadopago + debtMercadopago, tarjeta: tarjeta + debtTarjeta, cashExpected, profit };
}

function formatMoney(v) {
    return `$${(Number(v) || 0).toFixed(2)}`;
}

function todayStr() {
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
}

function renderCashClosure() {
    const dateStr = getSelectedClosureDateStr();
    const summary = computeDailySummary(dateStr);
    const existing = getClosureByDate(dateStr);

    const countEl = document.getElementById('closure-sales-count');
    const totalEl = document.getElementById('closure-total-display');
    const cashEl = document.getElementById('closure-cash-display');
    const transferEl = document.getElementById('closure-transfer-display');
    const creditEl = document.getElementById('closure-credit-display');
    const debtEl = document.getElementById('closure-debt-payment-display');
    const mpEl = document.getElementById('closure-mp-display');
    const tarjetaEl = document.getElementById('closure-tarjeta-display');
    const cashExpectedEl = document.getElementById('closure-cash-expected-display');
    const profitEl = document.getElementById('closure-profit-display');
    const cashCountedInput = document.getElementById('closure-cash-counted');
    const diffEl = document.getElementById('closure-diff-display');
    const statusEl = document.getElementById('closure-status');
    const btnClose = document.getElementById('btn-close-day');
    const btnReopen = document.getElementById('btn-reopen-day');

    if (countEl) countEl.innerText = summary.count;
    if (totalEl) totalEl.innerText = formatMoney(summary.total);
    if (cashEl) cashEl.innerText = formatMoney(summary.cash);
    if (transferEl) transferEl.innerText = formatMoney(summary.transfer);
    if (creditEl) creditEl.innerText = formatMoney(summary.credit);
    if (debtEl) debtEl.innerText = formatMoney(summary.debtPayment);
    if (mpEl) mpEl.innerText = formatMoney(summary.mercadopago);
    if (tarjetaEl) tarjetaEl.innerText = formatMoney(summary.tarjeta);
    if (cashExpectedEl) cashExpectedEl.innerText = formatMoney(summary.cashExpected);
    if (profitEl) profitEl.innerText = formatMoney(summary.profit || 0);

    if (cashCountedInput) {
        if (existing && (existing.cashCounted !== null && typeof existing.cashCounted !== 'undefined')) {
            cashCountedInput.value = existing.cashCounted;
            cashCountedInput.disabled = true;
        } else {
            cashCountedInput.disabled = false;
            if (!cashCountedInput.value) cashCountedInput.value = '';
        }
    }

    const countedVal = existing ? (existing.cashCounted || 0) : parseFloat((cashCountedInput && cashCountedInput.value) || '0') || 0;
    const diff = existing ? (existing.diff || 0) : (countedVal - summary.cashExpected);
    if (diffEl) diffEl.innerText = formatMoney(diff);

    if (statusEl) {
        statusEl.innerText = existing
            ? `Estado: CERRADO (registrado ${existing.createdAt || ''})`
            : 'Estado: ABIERTO';
    }

    if (btnClose) btnClose.style.display = existing ? 'none' : 'inline-flex';
    if (btnReopen) btnReopen.style.display = existing ? 'inline-flex' : 'none';

    renderClosuresTable();
}

function recalcCashClosureDiff() {
    const dateStr = getSelectedClosureDateStr();
    const existing = getClosureByDate(dateStr);
    if (existing) return;

    const summary = computeDailySummary(dateStr);
    const cashCountedInput = document.getElementById('closure-cash-counted');
    const diffEl = document.getElementById('closure-diff-display');

    const countedVal = parseFloat((cashCountedInput && cashCountedInput.value) || '0') || 0;
    const diff = countedVal - summary.cashExpected;
    if (diffEl) diffEl.innerText = formatMoney(diff);
}

function closeCashDay() {
    const dateStr = getSelectedClosureDateStr();
    if (isDayClosed(dateStr)) {
        alert('Ese día ya está cerrado.');
        return;
    }

    const summary = computeDailySummary(dateStr);
    const cashCountedInput = document.getElementById('closure-cash-counted');
    const cashCounted = parseFloat((cashCountedInput && cashCountedInput.value) || '0') || 0;
    const diff = cashCounted - summary.cashExpected;

    if (!confirm(`¿Confirmar cierre del día ${dateStr}?`)) return;

    const record = {
        id: Date.now(),
        date: dateStr,
        salesCount: summary.count,
        total: summary.total,
        cash: summary.cash,
        transfer: summary.transfer,
        credit: summary.credit,
        debtPayment: summary.debtPayment,
        mercadopago: summary.mercadopago,
        tarjeta: summary.tarjeta,
        cashExpected: summary.cashExpected,
        cashCounted: cashCounted,
        diff: diff,
        profit: summary.profit || 0,
        createdAt: new Date().toLocaleString()
    };

    cashClosures.unshift(record);
    saveCashClosures();
    renderCashClosure();
    alert('Cierre guardado.');
}

function reopenCashDay() {
    const dateStr = getSelectedClosureDateStr();
    const existing = getClosureByDate(dateStr);
    if (!existing) {
        alert('No hay cierre para esta fecha.');
        return;
    }
    if (!confirm(`¿Reabrir el día ${dateStr}? Esto eliminará el cierre guardado.`)) return;

    cashClosures = cashClosures.filter(c => c.date !== dateStr);
    saveCashClosures();

    const cashCountedInput = document.getElementById('closure-cash-counted');
    if (cashCountedInput) cashCountedInput.value = '';

    renderCashClosure();
}

function deleteClosureByDate(dateStr) {
    const existing = getClosureByDate(dateStr);
    if (!existing) return;
    if (!confirm(`¿Eliminar el cierre del ${dateStr}?`)) return;
    cashClosures = cashClosures.filter(c => c.date !== dateStr);
    saveCashClosures();
    renderCashClosure();
}

function renderClosuresTable() {
    const tbody = document.getElementById('closures-list');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!cashClosures || cashClosures.length === 0) {
        tbody.innerHTML = '<tr><td colspan="12" style="text-align:center; padding: 20px; color: #94a3b8;">No hay cierres registrados</td></tr>';
        return;
    }

    cashClosures.forEach(c => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${c.date}</td>
            <td>${c.salesCount}</td>
            <td>${formatMoney(c.total)}</td>
            <td>${formatMoney(c.cash)}</td>
            <td>${formatMoney(c.transfer)}</td>
            <td>${formatMoney(c.mercadopago || 0)}</td>
            <td>${formatMoney(c.tarjeta || 0)}</td>
            <td>${formatMoney(c.credit)}</td>
            <td>${formatMoney(c.debtPayment)}</td>
            <td>${formatMoney(c.cashCounted)}</td>
            <td>${formatMoney(c.diff)}</td>
            <td>
                <button class="btn-small" onclick="deleteClosureByDate('${c.date}')" title="Eliminar cierre">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function focusBarcodeInput() {
    const barcodeInput = document.getElementById('barcode-input');
    if (barcodeInput) barcodeInput.focus();
}

function setupGlobalBarcodeCapture() {
    let buffer = '';
    let lastKeyTime = 0;
    const maxInterKeyDelayMs = 120;

    document.addEventListener('keydown', (e) => {
        if (!isPosActive()) return;

        const activeEl = document.activeElement;
        const activeTag = activeEl && activeEl.tagName ? activeEl.tagName.toLowerCase() : '';
        const activeId = activeEl && activeEl.id ? activeEl.id : '';
        const isTypingInOtherField = (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') && activeId !== 'barcode-input';
        if (isTypingInOtherField) return;

        if (e.key === 'Enter') {
            const input = buffer.trim();
            buffer = '';
            lastKeyTime = 0;
            if (!input) return;

            // Modo balanza activo: redirigir al campo de peso
            const weightModal = document.getElementById('weight-sale-modal');
            const isWeightModalOpen = weightModal && weightModal.style.display !== 'none' && weightModal.style.display !== '';

            if (balanzaMode && isWeightModalOpen) {
                const weightField = document.getElementById('weight-kg');
                if (weightField) {
                    weightField.value = input;
                    weightField.dispatchEvent(new Event('input'));
                }
                return;
            }

            const barcodeInput = document.getElementById('barcode-input');
            if (barcodeInput) {
                barcodeInput.value = input;
                handleBarcodeInput({ key: 'Enter', preventDefault: () => { }, target: barcodeInput });
            }
            return;
        }

        if (e.key.length !== 1) return;
        const now = Date.now();

        if (lastKeyTime && (now - lastKeyTime) > maxInterKeyDelayMs) {
            buffer = '';
        }

        lastKeyTime = now;
        buffer += e.key;
    });
}

// ============================================================
//  SUPABASE AUTH + SUSCRIPCIÓN
// ============================================================
let sb = null;
let currentUser = null;
let userProfile = null;
let authMode = 'login';
let subscriptionState = 'unknown'; // trial | active | expired | unknown
const PROFILE_CACHE_KEY = 'kiosco_profile_cache';
const OFFLINE_GRACE_DAYS = 5;

function initSupabase() {
    if (typeof supabase === 'undefined' || typeof SUPABASE_URL === 'undefined' || !SUPABASE_ANON_KEY || SUPABASE_ANON_KEY === 'PEGAR_ANON_KEY_AQUI') {
        showAuthError('Falta configurar Supabase. Avisale al administrador.');
        document.getElementById('auth-screen').style.display = 'flex';
        return false;
    }
    sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    return true;
}

function showAuthError(msg) {
    const el = document.getElementById('auth-error');
    if (el) el.textContent = msg || '';
}

function hideAuthError() {
    showAuthError('');
}

function switchAuthTab(mode) {
    authMode = mode;
    document.getElementById('tab-login').classList.toggle('active', mode === 'login');
    document.getElementById('tab-register').classList.toggle('active', mode === 'register');
    document.getElementById('auth-name-field').style.display = mode === 'register' ? 'block' : 'none';
    document.getElementById('auth-submit-btn').textContent = mode === 'login' ? 'Ingresar' : 'Crear cuenta gratis';
    document.getElementById('auth-password').setAttribute('autocomplete', mode === 'login' ? 'current-password' : 'new-password');
    hideAuthError();
}

async function handleAuthSubmit() {
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;
    const kioskName = (document.getElementById('auth-kiosk-name')?.value || '').trim();

    if (!email || !password) { showAuthError('Completá email y contraseña.'); return; }
    if (password.length < 6) { showAuthError('La contraseña debe tener al menos 6 caracteres.'); return; }

    const btn = document.getElementById('auth-submit-btn');
    btn.disabled = true;
    hideAuthError();

    try {
        if (authMode === 'login') {
            const { error } = await sb.auth.signInWithPassword({ email, password });
            if (error) throw error;
        } else {
            const { data, error } = await sb.auth.signUp({
                email,
                password,
                options: { data: { kiosk_name: kioskName || null } }
            });
            if (error) throw error;
            if (data.user && !data.session) {
                showAuthError('Te enviamos un email de confirmación. Abrilo y después ingresá.');
                btn.disabled = false;
                return;
            }
        }
        // El resto del flujo continúa en onAuthStateChange
    } catch (err) {
        showAuthError(translateAuthError(err));
        btn.disabled = false;
    }
}

function translateAuthError(err) {
    const msg = (err && err.message) || '';
    if (/invalid login credentials/i.test(msg)) return 'Email o contraseña incorrectos.';
    if (/already registered|already exists/i.test(msg)) return 'Ya existe una cuenta con ese email. Ingresá.';
    if (/email not confirmed/i.test(msg)) return 'Confirmá tu email primero (revisá la bandeja de entrada/spam).';
    if (/weak password|at least 6/i.test(msg)) return 'La contraseña es muy débil (mínimo 6 caracteres).';
    if (/rate limit|too many/i.test(msg)) return 'Demasiados intentos. Esperá unos minutos.';
    return msg || 'Error de autenticación. Intentá de nuevo.';
}

async function authLogout() {
    try { await sb.auth.signOut(); } catch (e) { /* noop */ }
    currentUser = null;
    userProfile = null;
    subscriptionState = 'unknown';
    appInitializedFor = null;
    document.getElementById('auth-screen').style.display = 'flex';
    document.getElementById('paywall-screen').style.display = 'none';
    document.getElementById('auth-submit-btn').disabled = false;
}

// Calcula el estado de suscripción a partir del perfil
function computeSubscriptionState(profile) {
    if (!profile) return 'expired';
    const now = Date.now();

    if (profile.plan === 'active') {
        if (!profile.subscription_ends_at) return 'active'; // admin lo activó sin fecha
        return new Date(profile.subscription_ends_at).getTime() > now ? 'active' : 'expired';
    }

    if (profile.trial_ends_at && new Date(profile.trial_ends_at).getTime() > now) return 'trial';
    return 'expired';
}

function subscriptionDaysLeft(profile) {
    const state = computeSubscriptionState(profile);
    if (state === 'active' && profile.subscription_ends_at) {
        return Math.ceil((new Date(profile.subscription_ends_at).getTime() - Date.now()) / 86400000);
    }
    if (state === 'trial' && profile.trial_ends_at) {
        return Math.ceil((new Date(profile.trial_ends_at).getTime() - Date.now()) / 86400000);
    }
    return 0;
}

async function loadProfile(userId) {
    const { data, error } = await sb
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

    if (error) {
        // Si el trigger no creó la fila, la creamos manualmente
        if (/PGRST116|0 rows|JSON object/i.test(error.message || '') || error.code === 'PGRST116') {
            const { data: created, error: insErr } = await sb
                .from('profiles')
                .insert({ id: userId })
                .select()
                .single();
            if (insErr) throw insErr;
            return created;
        }
        throw error;
    }
    return data;
}

function cacheProfile(profile) {
    try { localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile)); } catch (e) { /* noop */ }
}

function getCachedProfile() {
    try { return JSON.parse(localStorage.getItem(PROFILE_CACHE_KEY) || 'null'); } catch (e) { return null; }
}

// Nombre del kiosco para tickets/etiquetas/UI
function getKioskName() {
    return (userProfile && userProfile.kiosk_name)
        || localStorage.getItem('kiosco_name_cache')
        || 'KioscoFlow';
}

function updateUserBadge() {
    const nameEl = document.getElementById('user-display-name');
    const badgeEl = document.getElementById('user-plan-badge');
    const avatarEl = document.getElementById('user-avatar');
    if (!nameEl) return;

    const displayName = (userProfile && userProfile.kiosk_name) || (currentUser && currentUser.email) || 'Usuario';
    nameEl.textContent = displayName;
    if (avatarEl) avatarEl.textContent = (displayName || 'U').trim().charAt(0).toUpperCase();

    if (subscriptionState === 'trial') {
        const d = subscriptionDaysLeft(userProfile);
        badgeEl.textContent = `Trial · ${d}d`;
        badgeEl.style.color = '#fbbf24';
    } else if (subscriptionState === 'active') {
        badgeEl.textContent = 'Plan activo';
        badgeEl.style.color = '#34d399';
    } else {
        badgeEl.textContent = 'Sin suscripción';
        badgeEl.style.color = '#f87171';
    }
}

function showPaywall() {
    document.getElementById('paywall-screen').style.display = 'flex';
    document.getElementById('auth-screen').style.display = 'none';
    const priceEl = document.getElementById('paywall-price');
    if (priceEl && typeof PLAN_PRICE_LABEL !== 'undefined') {
        priceEl.textContent = PLAN_PRICE_LABEL.replace('/mes', '');
    }
    const waBtn = document.getElementById('paywall-whatsapp-btn');
    if (waBtn && typeof ADMIN_WHATSAPP !== 'undefined' && ADMIN_WHATSAPP !== '549XXXXXXXXXX') {
        const msg = encodeURIComponent(`Hola, quiero suscribir mi kiosco a KioscoFlow. Mi email: ${currentUser ? currentUser.email : ''}`);
        waBtn.href = `https://wa.me/${ADMIN_WHATSAPP}?text=${msg}`;
    }
}

function hideAllGates() {
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('paywall-screen').style.display = 'none';
}

let appInitializedFor = null;

// Flujo principal tras login exitoso
async function onUserAuthenticated(user) {
    currentUser = user;
    if (appInitializedFor === user.id && subscriptionState !== 'expired') {
        hideAllGates();
        return;
    }
    try {
        userProfile = await loadProfile(user.id);
        cacheProfile(userProfile);
    } catch (err) {
        // Sin internet o error de red: usar caché con período de gracia
        const cached = getCachedProfile();
        if (cached && cached.id === user.id) {
            const ageDays = (Date.now() - new Date(cached.updated_at || Date.now()).getTime()) / 86400000;
            if (ageDays <= OFFLINE_GRACE_DAYS && computeSubscriptionState(cached) !== 'expired') {
                userProfile = cached;
            } else {
                showAuthError('No se pudo conectar con el servidor. Revisá tu internet e intentá de nuevo.');
                document.getElementById('auth-screen').style.display = 'flex';
                return;
            }
        } else {
            showAuthError('No se pudo cargar tu perfil. Revisá tu internet e intentá de nuevo.');
            document.getElementById('auth-screen').style.display = 'flex';
            return;
        }
    }

    subscriptionState = computeSubscriptionState(userProfile);
    updateUserBadge();

    if (subscriptionState === 'expired') {
        showPaywall();
        return;
    }

    hideAllGates();
    appInitializedFor = user.id;
    initApp();

    // Autocompletar nombre en etiquetas de góndola si está vacío
    if (labelConfig && !labelConfig.storeName && userProfile.kiosk_name) {
        labelConfig.storeName = userProfile.kiosk_name;
        persistLabelConfig();
        renderLabelConfigPanel();
    }

    // Onboarding: pedir nombre del kiosco si no tiene
    if (!userProfile.kiosk_name) {
        setTimeout(() => openModal('kiosk-name-modal'), 300);
    }
}

async function saveKioskName() {
    const input = document.getElementById('kiosk-name-input');
    const name = (input.value || '').trim();
    if (!name) { input.focus(); return; }

    userProfile.kiosk_name = name;
    try {
        await sb.from('profiles').update({ kiosk_name: name }).eq('id', currentUser.id);
        cacheProfile(userProfile);
    } catch (e) { /* se guarda local igual */ }
    localStorage.setItem('kiosco_name_cache', name);

    // Autocompletar nombre en etiquetas si está vacío
    if (labelConfig && !labelConfig.storeName) {
        labelConfig.storeName = name;
        persistLabelConfig();
    }

    updateUserBadge();
    closeModal('kiosk-name-modal');
    renderLabelConfigPanel();
}

// Re-verifica suscripción periódicamente (cada 5 min)
function startSubscriptionWatcher() {
    setInterval(async () => {
        if (!sb || !currentUser) return;
        try {
            const fresh = await loadProfile(currentUser.id);
            userProfile = fresh;
            cacheProfile(fresh);
            const state = computeSubscriptionState(fresh);
            if (state !== subscriptionState) {
                subscriptionState = state;
                updateUserBadge();
                if (state === 'expired') showPaywall();
            }
        } catch (e) { /* offline: se usa caché */ }
    }, 5 * 60 * 1000);
}

async function initAuth() {
    if (!initSupabase()) return;

    const { data: { session } } = await sb.auth.getSession();
    if (session && session.user) {
        await onUserAuthenticated(session.user);
    } else {
        document.getElementById('auth-screen').style.display = 'flex';
    }

    sb.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' && session && session.user) {
            onUserAuthenticated(session.user);
        } else if (event === 'SIGNED_OUT') {
            authLogout();
        }
    });
}

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    initAuth();
});

function initApp() {
    loadData();
    renderProducts('all');
    renderInventory();
    renderSalesHistory();
    renderClients();
    renderClientSelect();
    initCashClosureDate();
    renderCashClosure();
    updateStats();
    startClock();

    setupGlobalBarcodeCapture();
    focusBarcodeInput();

    renderLabelPanel();

    updateSurchargeLabels();

    // Init balanza mode UI
    if (balanzaMode) {
        const btn = document.getElementById('balanza-toggle');
        if (btn) {
            btn.classList.add('active');
            btn.innerHTML = '<i class="fa-solid fa-weight-scale"></i> <span>Balanza ON</span>';
        }
    }

    startSubscriptionWatcher();
}

// Load data from LocalStorage or Initialize defaults
function loadData() {
    const savedProducts = localStorage.getItem('kiosco_products');
    const savedSales = localStorage.getItem('kiosco_sales');
    const savedClients = localStorage.getItem('kiosco_clients');
    const savedClosures = localStorage.getItem('kiosco_cash_closures');

    if (savedProducts) {
        products = JSON.parse(savedProducts);
        // Normalizar productos viejos que no tienen saleType
        products = products.map(p => ({
            ...p,
            saleType: p.saleType || 'unit',
            pricePerKg: p.pricePerKg || 0,
            cost: (typeof p.cost === 'number' && p.cost > 0) ? p.cost : 0,
            marginPct: (typeof p.marginPct === 'number') ? p.marginPct : null,
            priceHistory: Array.isArray(p.priceHistory) ? p.priceHistory : []
        }));
    } else {
        // Initial Seed Data
        products = [
            { id: 1, name: 'Coca Cola 500ml', category: 'Bebidas', price: 15.00, stock: 50, emoji: '🥤', barcode: '7790895001017', saleType: 'unit', pricePerKg: 0, priceHistory: [] },
            { id: 2, name: 'Agua Mineral', category: 'Bebidas', price: 10.00, stock: 40, emoji: '💧', barcode: '7790315001011', saleType: 'unit', pricePerKg: 0, priceHistory: [] },
            { id: 3, name: 'Papas Fritas Lays', category: 'Snacks', price: 25.00, stock: 20, emoji: '🥔', barcode: '7790310001012', saleType: 'unit', pricePerKg: 0, priceHistory: [] },
            { id: 4, name: 'Chocolate Milka', category: 'Golosinas', price: 30.00, stock: 30, emoji: '🍫', barcode: '7622300001018', saleType: 'unit', pricePerKg: 0, priceHistory: [] },
            { id: 5, name: 'Galletas Oreo', category: 'Snacks', price: 20.00, stock: 25, emoji: '🍪', barcode: '7622210001019', saleType: 'unit', pricePerKg: 0, priceHistory: [] },
            { id: 6, name: 'Chicle Beldent', category: 'Golosinas', price: 5.00, stock: 100, emoji: '🍬', barcode: '7790310001234', saleType: 'unit', pricePerKg: 0, priceHistory: [] },
            { id: 7, name: 'Detergente', category: 'Limpieza', price: 45.00, stock: 10, emoji: '🧴', barcode: '7791234001015', saleType: 'unit', pricePerKg: 0, priceHistory: [] },
            { id: 8, name: 'Cerveza Lata', category: 'Bebidas', price: 35.00, stock: 48, emoji: '🍺', barcode: '7790742001016', saleType: 'unit', pricePerKg: 0, priceHistory: [] },
            // Productos por peso (ejemplos)
            { id: 9, name: 'Costillas de Cerdo', category: 'Carnes', price: 0, stock: 999999, emoji: '🥩', barcode: '', saleType: 'weight', pricePerKg: 2500, priceHistory: [] },
            { id: 10, name: 'Milanesas', category: 'Carnes', price: 0, stock: 999999, emoji: '🍖', barcode: '', saleType: 'weight', pricePerKg: 2100, priceHistory: [] },
            { id: 11, name: 'Pollo', category: 'Carnes', price: 0, stock: 999999, emoji: '🍗', barcode: '', saleType: 'weight', pricePerKg: 1200, priceHistory: [] },
            { id: 12, name: 'Fiambre', category: 'Fiambres', price: 0, stock: 999999, emoji: '🥓', barcode: '', saleType: 'weight', pricePerKg: 1800, priceHistory: [] },
            { id: 13, name: 'Sal Suelto', category: 'Varios', price: 0, stock: 999999, emoji: '🧂', barcode: '', saleType: 'weight', pricePerKg: 500, priceHistory: [] },
            { id: 14, name: 'Tomate', category: 'Verduras', price: 0, stock: 999999, emoji: '🍅', barcode: '', saleType: 'weight', pricePerKg: 800, priceHistory: [] },
            { id: 15, name: 'Lechuga', category: 'Verduras', price: 0, stock: 999999, emoji: '🥬', barcode: '', saleType: 'weight', pricePerKg: 600, priceHistory: [] },
        ];
        saveProducts();
    }

    if (savedSales) {
        sales = JSON.parse(savedSales);
    }

    if (savedClients) {
        clients = JSON.parse(savedClients);
    }

    // Migration: add status field to existing credit sales
    let dataMigrated = false;
    sales.forEach(s => {
        if (s.paymentMethod === 'credit' && !s.status) {
            s.status = 'pending';
            dataMigrated = true;
        }
    });
    if (dataMigrated) {
        clients.forEach(c => {
            if ((c.debt || 0) <= 0) {
                sales.forEach(s => {
                    if (s.clientId == c.id && s.paymentMethod === 'credit') {
                        s.status = 'paid';
                    }
                });
            }
        });
        saveSales();
    }

    // Migration: convert old locale date strings to YYYY-MM-DD
    let datesMigrated = false;
    sales.forEach(s => {
        if (s.date && !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) {
            const parsed = new Date(s.date);
            if (!isNaN(parsed.getTime())) {
                s.date = parsed.getFullYear() + '-' + String(parsed.getMonth() + 1).padStart(2, '0') + '-' + String(parsed.getDate()).padStart(2, '0');
                datesMigrated = true;
            }
        }
    });
    if (datesMigrated) saveSales();

    if (savedClosures) {
        cashClosures = JSON.parse(savedClosures);
    }

    const savedSurcharge = localStorage.getItem('kiosco_surcharge_config');
    if (savedSurcharge) {
        surchargeConfig = JSON.parse(savedSurcharge);
    }

    loadLabelConfig();
}

function saveProducts() {
    localStorage.setItem('kiosco_products', JSON.stringify(products));
}

function saveSales() {
    localStorage.setItem('kiosco_sales', JSON.stringify(sales));
}

function saveClients() {
    localStorage.setItem('kiosco_clients', JSON.stringify(clients));
}

function saveCashClosures() {
    localStorage.setItem('kiosco_cash_closures', JSON.stringify(cashClosures));
}

function persistSurchargeConfig() {
    localStorage.setItem('kiosco_surcharge_config', JSON.stringify(surchargeConfig));
}

// --- Navigation ---
// --- Navigation ---
function showSection(sectionId, element) {
    // Nav active state
    document.querySelectorAll('.nav-links li').forEach(li => li.classList.remove('active'));
    // If element is passed, use it; otherwise try to find it (fallback)
    if (element) {
        element.classList.add('active');
    } else {
        // Fallback if called without element (e.g. from code)
        // This is less critical but good for robustness
    }

    // Section visibility
    document.querySelectorAll('section').forEach(sec => {
        sec.classList.remove('active-section');
        sec.classList.add('hidden-section'); // Ensure hidden is added back
    });

    const targetSection = document.getElementById(sectionId);
    if (targetSection) {
        targetSection.classList.add('active-section');
        targetSection.classList.remove('hidden-section');
    }

    // Refresh views
    if (sectionId === 'inventory') renderInventory();
    if (sectionId === 'labels') renderLabelPanel();
    if (sectionId === 'sales') renderSalesHistory();
    if (sectionId === 'clients') renderClients();
    if (sectionId === 'cash-closure') {
        initCashClosureDate();
        renderCashClosure();
    }

    if (sectionId === 'pos') {
        focusBarcodeInput();
    }
}

// --- POS Logic ---
function filterCategory(category) {
    // Update active tab logic
    const tabs = document.querySelectorAll('.category-tabs .tab');
    tabs.forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');

    renderProducts(category);
}

function filterProducts() {
    const term = document.getElementById('pos-search').value.toLowerCase();
    const filtered = products.filter(p => p.name.toLowerCase().includes(term));
    renderGrid(filtered);
}

// --- Barcode Scanner Logic ---
function handleBarcodeInput(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        const barcode = event.target.value.trim();

        if (!barcode) return;

        // Find product by barcode
        const product = products.find(p => p.barcode && p.barcode === barcode);

        if (product) {
            addToCart(product.id);
            // Clear the input
            event.target.value = '';
            // Show visual feedback
            event.target.style.borderColor = '#10b981';
            setTimeout(() => {
                event.target.style.borderColor = '';
            }, 500);
        } else {
            // Product not found
            alert(`Producto no encontrado con código: ${barcode}`);
            event.target.value = '';
            event.target.style.borderColor = '#ef4444';
            setTimeout(() => {
                event.target.style.borderColor = '';
            }, 500);
        }
    }
}

function renderProducts(category) {
    let filtered = products;
    if (category !== 'all') {
        filtered = products.filter(p => p.category === category);
    }
    renderGrid(filtered);
}

function renderGrid(list) {
    const container = document.getElementById('products-container');
    container.innerHTML = '';

    list.forEach(p => {
        const isWeight = p.saleType === 'weight';
        const div = document.createElement('div');
        div.className = 'product-card';
        div.onclick = () => addToCart(p.id);
        const hasImage = p.image && p.image.startsWith('data:');
        div.innerHTML = `
            ${isWeight ? '<span class="weight-badge">⚖️ Por kg</span>' : ''}
            ${hasImage
                ? `<div class="product-emoji"><img src="${p.image}" alt="${p.name}" class="product-thumb" onclick="event.stopPropagation();openLightbox('${p.image}')"></div>`
                : `<div class="product-emoji">${p.emoji || '📦'}</div>`
            }
            <div class="product-info">
                <div class="product-name" title="${p.name}">${p.name}</div>
                <div class="product-price">${isWeight ? '$' + p.pricePerKg.toFixed(2) + '/kg' : '$' + p.price.toFixed(2)}</div>
                ${isWeight ? '<div class="weight-price-kg">Venta por peso</div>' : '<div class="product-stock">Stock: ' + p.stock + '</div>'}
            </div>
        `;
        container.appendChild(div);
    });
}

function addToCart(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    // Si es producto por peso, abrir modal de peso con datos precargados
    if (product.saleType === 'weight') {
        openWeightModal(product);
        return;
    }

    if (product.stock <= 0) {
        alert('¡Sin stock!');
        return;
    }

    const existingItem = cart.find(item => item.id === productId);

    if (existingItem) {
        if (existingItem.qty < product.stock) {
            existingItem.qty++;
        } else {
            alert('No hay más stock disponible');
        }
    } else {
        cart.push({ ...product, qty: 1 });
    }
    renderCart();
}

function updateCartQty(productId, delta) {
    const cartItem = cart.find(item => item.id === productId);
    if (!cartItem) return;
    // Los items por peso no se pueden incrementar/decrementar
    if (cartItem.isWeightItem) return;
    const product = products.find(p => p.id === productId);

    const newQty = cartItem.qty + delta;
    if (newQty > 0) {
        if (product && newQty > product.stock) {
            alert('Stock máximo alcanzado');
            return;
        }
        cartItem.qty = newQty;
    }
    renderCart();
}

function removeFromCart(productId) {
    cart = cart.filter(item => item.id !== productId);
    renderCart();
}

function renderCart() {
    const container = document.getElementById('cart-items');
    const subtotalEl = document.getElementById('subtotal-display');
    const totalEl = document.getElementById('total-display');

    container.innerHTML = '';

    if (cart.length === 0) {
        container.innerHTML = `
            <div class="empty-cart-msg">
                <i class="fa-solid fa-basket-shopping"></i>
                <p>El carrito está vacío</p>
            </div>`;
        subtotalEl.innerText = '$0.00';
        totalEl.innerText = '$0.00';
        return;
    }

    let total = 0;

    cart.forEach(item => {
        const itemTotal = item.price * item.qty;
        total += itemTotal;

        const div = document.createElement('div');
        div.className = 'cart-item';

        if (item.isWeightItem) {
            // Producto por peso: mostrar detalle sin controles de cantidad
            div.innerHTML = `
                <div class="cart-item-info">
                    <span class="cart-item-name">${item.name}</span>
                    <span class="cart-item-price">$${itemTotal.toFixed(2)}</span>
                </div>
                <div class="cart-item-controls">
                    <button class="btn-qty btn-remove" onclick="removeFromCart(${item.id})"><i class="fa-solid fa-trash"></i></button>
                </div>
            `;
        } else {
            div.innerHTML = `
                <div class="cart-item-info">
                    <span class="cart-item-name">${item.name}</span>
                    <span class="cart-item-price">$${item.price.toFixed(2)} x ${item.qty} = $${itemTotal.toFixed(2)}</span>
                </div>
                <div class="cart-item-controls">
                    <button class="btn-qty" onclick="updateCartQty(${item.id}, -1)">-</button>
                    <span>${item.qty}</span>
                    <button class="btn-qty" onclick="updateCartQty(${item.id}, 1)">+</button>
                    <button class="btn-qty btn-remove" onclick="removeFromCart(${item.id})"><i class="fa-solid fa-trash"></i></button>
                </div>
            `;
        }
        container.appendChild(div);
    });

    subtotalEl.innerText = `$${total.toFixed(2)}`;
    totalEl.innerText = `$${total.toFixed(2)}`;
}

function getSurchargeAmount(total, method) {
    const pct = getSurchargePercent(method);
    return total * (pct / 100);
}

function updateSurchargeLabels() {
    const methods = ['cash', 'transfer', 'mercadopago', 'tarjeta', 'credit'];
    methods.forEach(m => {
        const el = document.getElementById('surcharge-label-' + m);
        if (el) {
            const label = getSurchargeLabel(m);
            el.textContent = label;
        }
    });
}

function updateDebtSurchargeLabels() {
    const methods = ['cash', 'transfer', 'mercadopago', 'tarjeta'];
    methods.forEach(m => {
        const el = document.getElementById('debt-surcharge-label-' + m);
        if (el) {
            el.textContent = getSurchargeLabel(m);
        }
    });
    const selectedMethod = document.getElementById('debt-payment-method')?.value || 'cash';
    const amount = parseFloat(document.getElementById('debt-amount')?.value) || 0;
    const surchargePct = getSurchargePercent(selectedMethod);
    const surchargeAmount = getSurchargeAmount(amount, selectedMethod);
    const infoEl = document.getElementById('debt-surcharge-info');
    if (infoEl) {
        if (surchargePct > 0 && amount > 0) {
            infoEl.innerHTML = `Recargo (${surchargePct}%): <strong>${formatMoney(surchargeAmount)}</strong> | Total a pagar: <strong>${formatMoney(amount + surchargeAmount)}</strong>`;
            infoEl.style.display = 'block';
        } else {
            infoEl.style.display = 'none';
        }
    }
}

// Hook into renderCart to update surcharge labels and recalc totals
const originalRenderCartForSurcharge = renderCart;
renderCart = function () {
    originalRenderCartForSurcharge();
    updateSurchargeLabels();
    recalcTotal();
    // Also update mobile button
    if (document.getElementById('mobile-cart-count')) {
        const totalCount = cart.reduce((sum, item) => sum + item.qty, 0);
        const totalVal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
        document.getElementById('mobile-cart-count').innerText = `${totalCount} items`;
        document.getElementById('mobile-cart-total').innerText = `$${totalVal.toFixed(2)}`;
    }
};

function processSale(paymentMethod = 'cash') {
    if (cart.length === 0) {
        alert('Agrega productos al carrito primero.');
        return;
    }

    const todayDateStr = todayStr();
    if (isDayClosed(todayDateStr)) {
        alert('El día ya está CERRADO. Reabrí el cierre para poder registrar más ventas en esta fecha.');
        return;
    }

    const clientId = document.getElementById('pos-client-select').value;
    if (paymentMethod === 'credit' && !clientId) {
        alert('Para fiar (Cuenta Corriente) debés seleccionar un cliente.');
        return;
    }

    let totalSale = 0;
    const saleItems = [];

    cart.forEach(cartItem => {
        totalSale += cartItem.price * cartItem.qty;
        const entry = { name: cartItem.name, qty: cartItem.qty, price: cartItem.price };
        const itemCost = getSaleItemCost(cartItem);
        if (itemCost !== undefined) entry.unitCost = itemCost;
        saleItems.push(entry);
        if (cartItem.isWeightItem) return;
        const productIndex = products.findIndex(p => p.id === cartItem.id);
        if (productIndex !== -1) {
            products[productIndex].stock -= cartItem.qty;
        }
    });

    // Redondeo y Bonificación
    const roundingData = getRoundingData();
    const bonificationData = getBonificationData();
    const roundingAmount = roundingData ? roundingData.amount : 0;
    const bonificationDiscount = bonificationData ? bonificationData.discount : 0;
    const totalAfterAdjustments = totalSale + roundingAmount - bonificationDiscount;

    const surchargePct = getSurchargePercent(paymentMethod);
    const surchargeAmount = getSurchargeAmount(totalAfterAdjustments, paymentMethod);
    const totalWithSurcharge = totalAfterAdjustments + surchargeAmount;

    const methodNames = {
        cash: 'EFECTIVO',
        transfer: 'TRANSFERENCIA',
        credit: 'FIADO (Cuenta Corriente)',
        mercadopago: 'MERCADO PAGO',
        tarjeta: 'TARJETA'
    };
    const methodName = methodNames[paymentMethod] || paymentMethod.toUpperCase();

    let confirmMsg = `💰 Subtotal: ${formatMoney(totalSale)}`;
    if (roundingAmount !== 0) {
        confirmMsg += `\n🔄 Redondeo: ${roundingAmount >= 0 ? '+' : ''}${formatMoney(roundingAmount)}`;
    }
    if (bonificationDiscount > 0) {
        confirmMsg += `\n🎁 Bonificación: -${formatMoney(bonificationDiscount)}`;
    }
    if (surchargePct > 0) {
        confirmMsg += `\n📈 Recargo (${surchargePct}%): ${formatMoney(surchargeAmount)}`;
    }
    confirmMsg += `\n💵 Total: ${formatMoney(totalWithSurcharge)}`;
    confirmMsg += `\n💳 Método: ${methodName}`;

    if (clientId) {
        const client = clients.find(c => c.id == clientId);
        if (client) confirmMsg += `\n👤 Cliente: ${client.name}`;
    }

    if (!confirm(confirmMsg + '\n\n¿Confirmar venta?')) return;

    // Handle Debt
    let clientName = 'Consumidor Final';
    if (clientId) {
        const clientIndex = clients.findIndex(c => c.id == clientId);
        if (clientIndex !== -1) {
            clientName = clients[clientIndex].name;
            if (paymentMethod === 'credit') {
                clients[clientIndex].debt = (clients[clientIndex].debt || 0) + totalWithSurcharge;
                saveClients();
            }
        }
    }

    const newSale = {
        id: Date.now(),
        date: todayStr(),
        time: new Date().toLocaleTimeString(),
        items: saleItems,
        total: totalWithSurcharge,
        subtotal: totalSale,
        rounding: roundingData,
        bonification: bonificationData,
        surchargePct: surchargePct,
        surchargeAmount: surchargeAmount,
        clientId: clientId || null,
        clientName: clientName,
        paymentMethod: paymentMethod,
        status: paymentMethod === 'credit' ? 'pending' : undefined
    };
    sales.unshift(newSale);
    saveProducts();
    saveSales();

    cart = [];
    clearAdjustments();
    renderCart();
    renderProducts('all');
    updateStats();

    renderClientSelect();
    document.getElementById('pos-client-select').value = '';

    if (confirm('¡Venta exitosa! ¿Imprimir ticket?')) {
        printTicket(newSale.id);
    }
}

// --- Split Payment (Dos Métodos de Pago) ---
let splitPaymentSubtotal = 0;
let splitPaymentRounding = null;
let splitPaymentBonification = null;

const splitMethodNames = {
    cash: 'EFECTIVO',
    transfer: 'TRANSFERENCIA',
    mercadopago: 'MERCADO PAGO',
    tarjeta: 'TARJETA'
};

function openSplitPaymentModal() {
    if (cart.length === 0) {
        alert('Agrega productos al carrito primero.');
        return;
    }

    const todayDateStr = todayStr();
    if (isDayClosed(todayDateStr)) {
        alert('El día ya está CERRADO. Reabrí el cierre para poder registrar más ventas en esta fecha.');
        return;
    }

    let totalSale = 0;
    cart.forEach(cartItem => {
        totalSale += cartItem.price * cartItem.qty;
    });

    // Apply rounding and bonification to split payment
    const roundingData = getRoundingData();
    const bonificationData = getBonificationData();
    const roundingAmount = roundingData ? roundingData.amount : 0;
    const bonificationDiscount = bonificationData ? bonificationData.discount : 0;
    totalSale = totalSale + roundingAmount - bonificationDiscount;
    if (totalSale < 0) totalSale = 0;

    splitPaymentSubtotal = totalSale;
    splitPaymentRounding = roundingData;
    splitPaymentBonification = bonificationData;

    const clientId = document.getElementById('pos-client-select').value;
    let clientName = 'Consumidor Final';
    if (clientId) {
        const client = clients.find(c => c.id == clientId);
        if (client) clientName = client.name;
    }

    document.getElementById('split-client-name').textContent = 'Cliente: ' + clientName;
    document.getElementById('split-subtotal-display').textContent = formatMoney(totalSale);
    document.getElementById('split-amount-1').value = '';
    document.getElementById('split-amount-2').value = '';
    document.getElementById('split-surcharge-info-1').textContent = '';
    document.getElementById('split-surcharge-info-2').textContent = '';
    document.getElementById('split-total-subtotal').textContent = formatMoney(totalSale);
    document.getElementById('split-total-recargo').textContent = '$0.00';
    document.getElementById('split-recargo-row').style.display = 'none';
    document.getElementById('split-total-final').textContent = formatMoney(totalSale);
    document.getElementById('split-validation-msg').style.display = 'none';

    document.getElementById('split-method-1').value = 'cash';
    document.getElementById('split-method-2').value = 'mercadopago';

    openModal('split-payment-modal');
    document.getElementById('split-amount-1').focus();
}

function updateSplitCalculation() {
    const m1 = document.getElementById('split-method-1').value;
    const m2 = document.getElementById('split-method-2').value;
    const amt1Input = document.getElementById('split-amount-1');
    const amt1 = parseFloat(amt1Input.value) || 0;
    const subtotal = splitPaymentSubtotal;

    const pct1 = getSurchargePercent(m1);
    const pct2 = getSurchargePercent(m2);

    const surcharge1 = amt1 * (pct1 / 100);
    const totalWithSurcharge1 = amt1 + surcharge1;

    document.getElementById('split-surcharge-info-1').textContent = pct1 > 0 ? `+${pct1}%` : '';

    if (amt1 > 0 && amt1 <= subtotal) {
        const remaining = subtotal - amt1;
        const surcharge2 = remaining * (pct2 / 100);
        const totalWithSurcharge2 = remaining + surcharge2;

        document.getElementById('split-amount-2').value = formatMoney(remaining);
        document.getElementById('split-surcharge-info-2').textContent = pct2 > 0 ? `+${pct2}%` : '';

        const totalRecargo = surcharge1 + surcharge2;
        const totalFinal = totalWithSurcharge1 + totalWithSurcharge2;

        document.getElementById('split-total-subtotal').textContent = formatMoney(subtotal);
        document.getElementById('split-total-recargo').textContent = formatMoney(totalRecargo);
        document.getElementById('split-recargo-row').style.display = totalRecargo > 0 ? 'flex' : 'none';
        document.getElementById('split-total-final').textContent = formatMoney(totalFinal);

        document.getElementById('split-validation-msg').style.display = 'none';
    } else if (amt1 > subtotal) {
        document.getElementById('split-amount-2').value = '$0.00';
        document.getElementById('split-surcharge-info-2').textContent = '';
        document.getElementById('split-total-recargo').textContent = '$0.00';
        document.getElementById('split-recargo-row').style.display = 'none';
        document.getElementById('split-total-final').textContent = formatMoney(subtotal);

        const msg = document.getElementById('split-validation-msg');
        msg.textContent = 'El monto no puede superar el total del carrito.';
        msg.style.display = 'block';
    } else {
        document.getElementById('split-amount-2').value = '$0.00';
        document.getElementById('split-surcharge-info-2').textContent = '';
        document.getElementById('split-total-recargo').textContent = '$0.00';
        document.getElementById('split-recargo-row').style.display = 'none';
        document.getElementById('split-total-final').textContent = formatMoney(subtotal);
        document.getElementById('split-validation-msg').style.display = 'none';
    }
}

function confirmSplitPayment() {
    const m1 = document.getElementById('split-method-1').value;
    const m2 = document.getElementById('split-method-2').value;
    const amt1 = parseFloat(document.getElementById('split-amount-1').value) || 0;
    const subtotal = splitPaymentSubtotal;

    if (amt1 <= 0) {
        alert('Ingresá el monto del primer método de pago.');
        return;
    }
    if (amt1 > subtotal) {
        alert('El monto del primer método no puede superar el total del carrito.');
        return;
    }
    if (Math.abs(amt1 - subtotal) < 0.01) {
        alert('Si el primer método cubre todo el total, usá el botón de pago correspondiente en vez de "Dos Métodos".');
        return;
    }
    if (m1 === m2) {
        alert('Elegí dos medios de pago diferentes.');
        return;
    }

    const amt2 = subtotal - amt1;
    const pct1 = getSurchargePercent(m1);
    const pct2 = getSurchargePercent(m2);
    const surcharge1 = amt1 * (pct1 / 100);
    const surcharge2 = amt2 * (pct2 / 100);
    const totalWithSurcharge1 = amt1 + surcharge1;
    const totalWithSurcharge2 = amt2 + surcharge2;
    const totalFinal = totalWithSurcharge1 + totalWithSurcharge2;
    const totalSurchargeAmount = surcharge1 + surcharge2;

    const clientId = document.getElementById('pos-client-select').value;
    let clientName = 'Consumidor Final';
    if (clientId) {
        const client = clients.find(c => c.id == clientId);
        if (client) clientName = client.name;
    }

    let confirmMsg = `💰 Subtotal: ${formatMoney(subtotal)}`;
    if (splitPaymentRounding && splitPaymentRounding.amount !== 0) {
        confirmMsg += `\n🔄 Redondeo: ${splitPaymentRounding.amount >= 0 ? '+' : ''}${formatMoney(splitPaymentRounding.amount)}`;
    }
    if (splitPaymentBonification && splitPaymentBonification.discount > 0) {
        confirmMsg += `\n🎁 Bonificación: -${formatMoney(splitPaymentBonification.discount)}`;
    }
    confirmMsg += `\n\n1️⃣ ${splitMethodNames[m1]}: ${formatMoney(amt1)}`;
    if (pct1 > 0) confirmMsg += ` (+${pct1}% recargo = ${formatMoney(surcharge1)})`;
    confirmMsg += `\n   Subtotal con recargo: ${formatMoney(totalWithSurcharge1)}`;
    confirmMsg += `\n\n2️⃣ ${splitMethodNames[m2]}: ${formatMoney(amt2)}`;
    if (pct2 > 0) confirmMsg += ` (+${pct2}% recargo = ${formatMoney(surcharge2)})`;
    confirmMsg += `\n   Subtotal con recargo: ${formatMoney(totalWithSurcharge2)}`;
    confirmMsg += `\n\n💵 Total a cobrar: ${formatMoney(totalFinal)}`;
    if (clientName !== 'Consumidor Final') confirmMsg += `\n👤 Cliente: ${clientName}`;

    if (!confirm(confirmMsg + '\n\n¿Confirmar venta con dos métodos de pago?')) return;

    const saleItems = [];
    cart.forEach(cartItem => {
        const entry = { name: cartItem.name, qty: cartItem.qty, price: cartItem.price };
        const itemCost = getSaleItemCost(cartItem);
        if (itemCost !== undefined) entry.unitCost = itemCost;
        saleItems.push(entry);
        if (cartItem.isWeightItem) return;
        const productIndex = products.findIndex(p => p.id === cartItem.id);
        if (productIndex !== -1) {
            products[productIndex].stock -= cartItem.qty;
        }
    });

    const newSale = {
        id: Date.now(),
        date: todayStr(),
        time: new Date().toLocaleTimeString(),
        items: saleItems,
        total: totalFinal,
        subtotal: cart.reduce((sum, item) => sum + (item.price * item.qty), 0),
        rounding: splitPaymentRounding,
        bonification: splitPaymentBonification,
        surchargePct: 0,
        surchargeAmount: totalSurchargeAmount,
        clientId: clientId || null,
        clientName: clientName,
        paymentMethod: 'split',
        paymentMethods: [
            { method: m1, amount: amt1, surchargePct: pct1, surchargeAmount: surcharge1, totalWithSurcharge: totalWithSurcharge1 },
            { method: m2, amount: amt2, surchargePct: pct2, surchargeAmount: surcharge2, totalWithSurcharge: totalWithSurcharge2 }
        ]
    };

    sales.unshift(newSale);
    saveProducts();
    saveSales();

    cart = [];
    clearAdjustments();
    renderCart();
    renderProducts('all');
    updateStats();
    renderClientSelect();
    document.getElementById('pos-client-select').value = '';
    closeModal('split-payment-modal');

    if (confirm('¡Venta exitosa! ¿Imprimir ticket?')) {
        printTicket(newSale.id);
    }
}

function renderClientSelect() {
    const select = document.getElementById('pos-client-select');
    const currentVal = select.value;

    select.innerHTML = '<option value="">Cliente: Consumidor Final</option>';

    clients.forEach(c => {
        const option = document.createElement('option');
        option.value = c.id;
        option.text = `${c.name} (Deuda: ${formatMoney(c.debt || 0)})`;
        select.appendChild(option);
    });

    select.value = currentVal;

    select.onchange = onPosClientChange;
    onPosClientChange();
}

function onPosClientChange() {
    const select = document.getElementById('pos-client-select');
    if (!select) return;
    renderClientCreditHistory(select.value);
}

function renderClientCreditHistory(clientId) {
    const container = document.getElementById('pos-client-credit-history');
    if (!container) return;

    if (!clientId) {
        container.style.display = 'none';
        container.innerHTML = '';
        return;
    }

    const client = clients.find(c => c.id == clientId);
    const creditSales = sales
        .filter(s => s.clientId == clientId && s.paymentMethod === 'credit' && s.status !== 'paid')
        .slice(0, 5);

    const currentDebt = client ? (client.debt || 0) : 0;

    let html = `
        <div class="client-credit-header" onclick="toggleClientCreditHistory()">
            <div>
                <h4>Compras Fiadas</h4>
                <span class="client-credit-debt">Deuda: ${formatMoney(currentDebt)}</span>
            </div>
            <div class="client-credit-action">
                <span>${creditSales.length} pendiente(s)</span>
                <i class="fa-solid fa-chevron-down" id="client-credit-chevron"></i>
            </div>
        </div>
        <div class="client-credit-list" id="client-credit-list" style="display:none;">`;

    if (creditSales.length === 0) {
        html += `<div class="credit-sale"><div class="items">No hay compras fiadas pendientes.</div></div>`;
    } else {
        creditSales.forEach(s => {
            const paidAmount = getPaidAmountForCreditSale(s.id);
            const remaining = (s.total || 0) - paidAmount;
            const itemsText = (s.items || []).map(i => `${i.qty}x ${i.name}`).join(', ');
            html += `
                <div class="credit-sale">
                    <div class="meta">
                        <span>${s.date || ''} ${s.time || ''}</span>
                        <span>${formatMoney(s.total || 0)} <small style="color:#fbbf24;">Restan: ${formatMoney(Math.max(0, remaining))}</small></span>
                    </div>
                    <div class="items">${itemsText || '-'}</div>
                </div>
            `;
        });
    }

    html += `</div>`;

    container.innerHTML = html;
    container.style.display = 'block';
}

function toggleClientCreditHistory() {
    const list = document.getElementById('client-credit-list');
    const chevron = document.getElementById('client-credit-chevron');
    if (!list) return;
    const isOpen = list.style.display === 'block';
    list.style.display = isOpen ? 'none' : 'block';
    if (chevron) chevron.style.transform = isOpen ? '' : 'rotate(180deg)';
}

// --- Inventory Logic ---
function renderInventory() {
    const tbody = document.getElementById('inventory-list');
    tbody.innerHTML = '';

    const searchEl = document.getElementById('inventory-search');
    const term = searchEl ? searchEl.value.toLowerCase().trim() : '';
    const list = term
        ? products.filter(p => p.name.toLowerCase().includes(term) || p.category.toLowerCase().includes(term) || (p.barcode && p.barcode.includes(term)))
        : products;

    if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding: 20px; color: #94a3b8;">' + (term ? 'No se encontraron productos para "' + term + '"' : 'No hay productos') + '</td></tr>';
        return;
    }

    list.forEach(p => {
        const isWeight = p.saleType === 'weight';
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                ${p.image && p.image.startsWith('data:')
                    ? `<img src="${p.image}" alt="" class="inv-thumb" onclick="openLightbox('${p.image}')">`
                    : ''
                }
                ${p.emoji || ''} ${p.name}
            </td>
            <td>${p.category}</td>
            <td><span class="tipo-badge ${isWeight ? 'tipo-badge-weight' : 'tipo-badge-unit'}">${isWeight ? 'Por kg' : 'Unidad'}</span></td>
            <td>${(p.cost && p.cost > 0) ? '$' + p.cost.toFixed(2) + (isWeight ? '/kg' : '') : '—'}</td>
            <td>${(typeof p.marginPct === 'number' && p.marginPct !== null) ? p.marginPct.toFixed(0) + '%' : '—'}</td>
            <td>${isWeight ? '$' + (p.pricePerKg || 0).toFixed(2) + '/kg' : '$' + p.price.toFixed(2)}</td>
            <td>${isWeight ? '—' : p.stock}</td>
            <td>
                <button class="btn-edit" onclick="openEditModal(${p.id})">
                    <i class="fa-solid fa-pencil"></i>
                </button>
                <button class="btn-danger" onclick="deleteProduct(${p.id})">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}


function handleProductForm(e) {
    e.preventDefault();
    const id = document.getElementById('prod-id').value;
    const name = document.getElementById('new-prod-name').value;
    const cat = document.getElementById('new-prod-cat').value;
    const saleType = document.getElementById('new-prod-sale-type').value;
    const barcode = document.getElementById('new-prod-barcode').value.trim();
    const emoji = document.getElementById('new-prod-emoji').value;
    const image = document.getElementById('new-prod-image')?.dataset?.base64 || '';

    if (saleType === 'weight') {
        var price = 0;
        var stock = 999999;
        var pricePerKg = parseFloat(document.getElementById('new-prod-price-kg').value);
        if (!pricePerKg || pricePerKg <= 0) {
            alert('Ingresá un precio por kg válido.');
            return;
        }
    } else {
        var price = parseFloat(document.getElementById('new-prod-price').value);
        var stock = parseInt(document.getElementById('new-prod-stock').value);
        var pricePerKg = 0;
    }

    var costInput = parseFloat(document.getElementById('new-prod-cost').value);
    var cost = isNaN(costInput) ? 0 : Math.max(0, costInput);
    var marginPct = null;
    if (document.getElementById('new-prod-margin').value !== '') {
        var m = parseFloat(document.getElementById('new-prod-margin').value);
        if (isNaN(m) || m < 0) {
            alert('Ingresá un porcentaje de ganancia válido.');
            return;
        }
        if (cost <= 0) {
            alert('Para usar el porcentaje primero debés cargar el costo del producto.');
            return;
        }
        marginPct = m;
    }

    if (id) {
        // Edit existing
        const index = products.findIndex(p => p.id == id);
        if (index !== -1) {
            const prev = products[index];
            const prevPrice = prev.saleType === 'weight' ? (prev.pricePerKg || 0) : (prev.price || 0);
            const nextPrice = saleType === 'weight' ? (pricePerKg || 0) : (price || 0);
            let priceHistory = Array.isArray(prev.priceHistory) ? prev.priceHistory.slice() : [];

            // Solo cuenta como cambio si el tipo de venta sigue siendo el mismo
            if (prev.saleType === saleType && prevPrice !== nextPrice) {
                priceHistory.unshift({ from: prevPrice, to: nextPrice, date: todayStr() });
                priceHistory = priceHistory.slice(0, 30);
            }

            products[index] = { ...prev, name, category: cat, price, stock, barcode, emoji, image: image || prev.image, saleType, pricePerKg, cost, marginPct, priceHistory };
        }
    } else {
        // Create new
        const newProduct = {
            id: Date.now(),
            name,
            category: cat,
            price,
            stock,
            barcode,
            emoji,
            image,
            saleType,
            pricePerKg,
            cost,
            marginPct,
            priceHistory: []
        };
        products.push(newProduct);
    }

    saveProducts();
    closeModal('add-product-modal');
    e.target.reset();
    document.getElementById('prod-id').value = '';
    // Reset image preview and hidden data
    const preview = document.getElementById('prod-image-preview');
    if (preview) { preview.style.display = 'none'; }
    const fileInput = document.getElementById('new-prod-image');
    if (fileInput) { delete fileInput.dataset.base64; fileInput.value = ''; }

    renderInventory();
    renderProducts('all');
}

function openEditModal(id) {
    const product = products.find(p => p.id === id);
    if (!product) return;

    const isWeight = product.saleType === 'weight';

    document.getElementById('prod-id').value = product.id;
    document.getElementById('new-prod-name').value = product.name;
    document.getElementById('new-prod-sale-type').value = product.saleType || 'unit';
    document.getElementById('new-prod-cat').value = product.category;
    document.getElementById('new-prod-price').value = product.price;
    document.getElementById('new-prod-stock').value = product.stock;
    document.getElementById('new-prod-barcode').value = product.barcode || '';
    document.getElementById('new-prod-emoji').value = product.emoji || '';
    document.getElementById('new-prod-price-kg').value = product.pricePerKg || '';
    document.getElementById('new-prod-cost').value = (product.cost && product.cost > 0) ? product.cost : '';
    document.getElementById('new-prod-margin').value = (typeof product.marginPct === 'number') ? product.marginPct : '';
    document.getElementById('modal-title').innerText = 'Editar Producto';
    document.getElementById('btn-save-prod').innerText = 'Guardar Cambios';

    // Show/hide fields based on type
    toggleSaleTypeFields();

    // Load image preview if exists
    const preview = document.getElementById('prod-image-preview');
    const fileInput = document.getElementById('new-prod-image');
    if (preview && product.image && product.image.startsWith('data:')) {
        preview.querySelector('img').src = product.image;
        preview.style.display = 'block';
        if (fileInput) fileInput.dataset.base64 = product.image;
    } else if (preview) {
        preview.style.display = 'none';
        preview.querySelector('img').src = '';
        if (fileInput) { delete fileInput.dataset.base64; }
    }

    openModal('add-product-modal');
}


// --- Product Image Functions ---
function previewProductImage(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
        alert('La imagen es muy grande. Máximo 5MB.');
        e.target.value = '';
        return;
    }
    const reader = new FileReader();
    reader.onload = function (ev) {
        const dataUrl = ev.target.result;
        const preview = document.getElementById('prod-image-preview');
        preview.querySelector('img').src = dataUrl;
        preview.style.display = 'block';
        e.target.dataset.base64 = dataUrl;
    };
    reader.onerror = function () {
        alert('Error al leer la imagen. Probá con otro archivo.');
        e.target.value = '';
    };
    reader.readAsDataURL(file);
}

function clearProductImage() {
    const preview = document.getElementById('prod-image-preview');
    const fileInput = document.getElementById('new-prod-image');
    preview.style.display = 'none';
    preview.querySelector('img').src = '';
    fileInput.value = '';
    delete fileInput.dataset.base64;
}
// --- End Product Image Functions ---

function toggleSaleTypeFields() {
    const type = document.getElementById('new-prod-sale-type').value;
    const unitFields = document.getElementById('unit-fields');
    const weightFields = document.getElementById('weight-fields');
    if (unitFields) unitFields.style.display = type === 'unit' ? 'block' : 'none';
    if (weightFields) weightFields.style.display = type === 'weight' ? 'block' : 'none';
    const priceField = document.getElementById('new-prod-price');
    const stockField = document.getElementById('new-prod-stock');
    const priceKgField = document.getElementById('new-prod-price-kg');
    if (priceField) priceField.required = type === 'unit';
    if (stockField) stockField.required = type === 'unit';
    if (priceKgField) priceKgField.required = type === 'weight';
    const costLabel = document.getElementById('new-prod-cost-label');
    if (costLabel) costLabel.innerText = type === 'weight' ? 'Costo por kg ($)' : 'Costo ($)';
}

// --- Costo / Porcentaje / Precio Automatico ---
function calcPriceFromMargin() {
    const cost = parseFloat(document.getElementById('new-prod-cost')?.value);
    const margin = parseFloat(document.getElementById('new-prod-margin')?.value);
    const saleType = document.getElementById('new-prod-sale-type')?.value;
    const priceField = document.getElementById(saleType === 'weight' ? 'new-prod-price-kg' : 'new-prod-price');
    if (!priceField) return;
    if (!isNaN(cost) && cost > 0 && !isNaN(margin) && margin >= 0) {
        priceField.value = (cost * (1 + margin / 100)).toFixed(2);
        calcMarginFromPrice();
    }
}

function calcMarginFromPrice() {
    const cost = parseFloat(document.getElementById('new-prod-cost')?.value);
    const saleType = document.getElementById('new-prod-sale-type')?.value;
    const priceField = document.getElementById(saleType === 'weight' ? 'new-prod-price-kg' : 'new-prod-price');
    const marginField = document.getElementById('new-prod-margin');
    if (!priceField || !marginField) return;
    const price = parseFloat(priceField.value);
    if (!isNaN(cost) && cost > 0 && !isNaN(price) && price >= 0) {
        marginField.value = (((price - cost) / cost) * 100).toFixed(1);
    }
}

function toggleBalanzaMode() {
    balanzaMode = !balanzaMode;
    localStorage.setItem('balanza_mode', JSON.stringify(balanzaMode));
    const btn = document.getElementById('balanza-toggle');
    if (btn) {
        btn.classList.toggle('active', balanzaMode);
        btn.innerHTML = balanzaMode
            ? '<i class="fa-solid fa-weight-scale"></i> <span>Balanza ON</span>'
            : '<i class="fa-solid fa-weight-scale"></i> <span>Balanza</span>';
    }
}

function deleteProduct(id) {
    if (confirm('¿Eliminar este producto?')) {
        products = products.filter(p => p.id !== id);
        saveProducts();
        renderInventory();
        renderProducts('all');
    }
}

// --- Surcharge Config ---
function openSurchargeConfig() {
    document.getElementById('surcharge-cash').value = surchargeConfig.cash || 0;
    document.getElementById('surcharge-transfer').value = surchargeConfig.transfer || 0;
    document.getElementById('surcharge-mercadopago').value = surchargeConfig.mercadopago || 0;
    document.getElementById('surcharge-tarjeta').value = surchargeConfig.tarjeta || 0;
    document.getElementById('surcharge-credit').value = surchargeConfig.credit || 0;
    openModal('surcharge-config-modal');
}

function saveSurchargeConfig(e) {
    e.preventDefault();
    surchargeConfig.cash = parseFloat(document.getElementById('surcharge-cash').value) || 0;
    surchargeConfig.transfer = parseFloat(document.getElementById('surcharge-transfer').value) || 0;
    surchargeConfig.mercadopago = parseFloat(document.getElementById('surcharge-mercadopago').value) || 0;
    surchargeConfig.tarjeta = parseFloat(document.getElementById('surcharge-tarjeta').value) || 0;
    surchargeConfig.credit = parseFloat(document.getElementById('surcharge-credit').value) || 0;
    persistSurchargeConfig();
    updateSurchargeLabels();
    closeModal('surcharge-config-modal');
    alert('Recargos guardados correctamente.');
}

function getSurchargePercent(method) {
    return surchargeConfig[method] || 0;
}

function getSurchargeLabel(method) {
    const pct = getSurchargePercent(method);
    return pct > 0 ? `+${pct}%` : '';
}

// --- Clients Logic ---
function renderClients() {
    const tbody = document.getElementById('clients-list');
    tbody.innerHTML = '';

    const searchEl = document.getElementById('clients-search');
    const term = searchEl ? searchEl.value.toLowerCase().trim() : '';
    const list = term
        ? clients.filter(c => c.name.toLowerCase().includes(term) || (c.phone && c.phone.includes(term)))
        : clients;

    if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 20px; color: #94a3b8;">' + (term ? 'No se encontraron clientes para "' + term + '"' : 'No hay clientes registrados') + '</td></tr>';
        return;
    }

    list.forEach(c => {
        const tr = document.createElement('tr');
        const hasPhone = c.phone && c.phone.trim();
        tr.innerHTML = `
            <td>${c.name}</td>
            <td>${c.phone || '-'}</td>
            <td style="color: ${(c.debt || 0) > 0 ? '#ff4d4d' : 'white'}; font-weight: bold;">${formatMoney(c.debt || 0)}</td>
            <td>
                <div style="display: flex; gap: 5px; flex-wrap: wrap; justify-content: flex-end;">
                    <button class="btn-small" onclick="showClientHistory(${c.id})" title="Ver historial de fiado" style="background: rgba(139, 92, 246, 0.2); color: #8b5cf6; border: 1px solid rgba(139, 92, 246, 0.3);">
                        <i class="fa-solid fa-clock-rotate-left"></i>
                    </button>
                    <button class="btn-small" onclick="openPayDebtModal(${c.id})" title="Pagar Deuda" style="background: rgba(16, 185, 129, 0.2); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3);">
                        <i class="fa-solid fa-hand-holding-dollar"></i>
                    </button>
                    ${hasPhone ? `<button class="btn-whatsapp" onclick="sendWhatsAppSummary(${c.id})" title="Enviar resumen por WhatsApp"><i class="fa-brands fa-whatsapp"></i></button>` : ''}
                    <button class="btn-edit" onclick="openEditModalClient(${c.id})" title="Editar">
                        <i class="fa-solid fa-pencil"></i>
                    </button>
                    <button class="btn-danger" onclick="deleteClient(${c.id})" title="Eliminar Cliente">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function handleClientForm(e) {
    e.preventDefault();
    const id = document.getElementById('client-id').value;
    const name = document.getElementById('client-name').value;
    const phone = document.getElementById('client-phone').value;

    if (id) {
        const index = clients.findIndex(c => c.id == id);
        if (index !== -1) {
            clients[index] = { ...clients[index], name, phone };
        }
    } else {
        clients.push({
            id: Date.now(),
            name,
            phone,
            debt: 0
        });
    }

    saveClients();
    closeModal('add-client-modal');
    e.target.reset();
    document.getElementById('client-id').value = '';
    renderClients();
    renderClientSelect();
}

function prepareNewClient() {
    document.getElementById('client-id').value = '';
    document.getElementById('add-client-form').reset();
    document.getElementById('client-modal-title').innerText = 'Agregar Nuevo Cliente';
    document.getElementById('btn-save-client').innerText = 'Guardar Cliente';
    openModal('add-client-modal');
}

function openEditModalClient(id) {
    const client = clients.find(c => c.id === id);
    if (!client) return;

    document.getElementById('client-id').value = client.id;
    document.getElementById('client-name').value = client.name;
    document.getElementById('client-phone').value = client.phone || '';
    document.getElementById('client-modal-title').innerText = 'Editar Cliente';
    document.getElementById('btn-save-client').innerText = 'Guardar Cambios';
    openModal('add-client-modal');
}

function deleteClient(id) {
    if (confirm('¿Eliminar cliente? Se perderá el registro de su deuda.')) {
        clients = clients.filter(c => c.id !== id);
        saveClients();
        renderClients();
        renderClientSelect();
    }
}

function openPayDebtModal(id) {
    const client = clients.find(c => c.id === id);
    if (!client) return;
    document.getElementById('debt-client-id').value = client.id;
    document.getElementById('debt-client-name').innerText = `Cliente: ${client.name}`;
    const debt = client.debt || 0;
    document.getElementById('current-debt-display').innerText = formatMoney(debt);
    document.getElementById('debt-amount').value = debt > 0 ? debt.toFixed(2) : '';
    // Reset payment method to cash
    document.getElementById('debt-payment-method').value = 'cash';
    document.querySelectorAll('.btn-payment-method').forEach(b => {
        b.classList.toggle('selected', b.dataset.method === 'cash');
    });
    updateDebtSurchargeLabels();
    openModal('pay-debt-modal');
}

function selectDebtPaymentMethod(btn) {
    document.querySelectorAll('.btn-payment-method').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    document.getElementById('debt-payment-method').value = btn.dataset.method;
    updateDebtSurchargeLabels();
}

function handleDebtPayment(e) {
    e.preventDefault();
    const amount = parseFloat(document.getElementById('debt-amount').value);
    const id = document.getElementById('debt-client-id').value;
    const paymentMethod = document.getElementById('debt-payment-method').value;

    const todayDateStr = todayStr();
    if (isDayClosed(todayDateStr)) {
        alert('El día ya está CERRADO. Reabrí el cierre para poder registrar pagos en esta fecha.');
        return;
    }

    if (!amount || amount <= 0) {
        alert('Monto inválido');
        return;
    }

    const index = clients.findIndex(c => c.id == id);
    if (index === -1) return;

    const surchargePct = getSurchargePercent(paymentMethod);
    const surchargeAmount = getSurchargeAmount(amount, paymentMethod);
    const totalWithSurcharge = amount + surchargeAmount;

    const methodLabels = { cash: 'EFECTIVO', transfer: 'TRANSFERENCIA', mercadopago: 'MERCADO PAGO', tarjeta: 'TARJETA' };
    const methodName = methodLabels[paymentMethod] || paymentMethod.toUpperCase();

    let confirmMsg = `💰 Monto a pagar: ${formatMoney(amount)}`;
    confirmMsg += `\n👤 Cliente: ${clients[index].name}`;
    confirmMsg += `\n💳 Método: ${methodName}`;
    if (surchargePct > 0) {
        confirmMsg += `\n📈 Recargo (${surchargePct}%): ${formatMoney(surchargeAmount)}`;
        confirmMsg += `\n💵 Total con recargo: ${formatMoney(totalWithSurcharge)}`;
    }

    if (!confirm(confirmMsg + '\n\n¿Confirmar pago de deuda?')) return;

    // Allocate payment across unpaid credit sales
    const unpaidCredits = getUnpaidCredits(clients[index].id);
    let remaining = amount;
    const paidCreditSaleIds = [];
    const paymentAllocations = {};

    unpaidCredits.sort((a, b) => a.id - b.id);
    for (const credit of unpaidCredits) {
        if (remaining <= 0) break;
        const creditRemaining = (credit.total || 0) - (credit.paidAmount || 0);
        if (creditRemaining <= 0) continue;
        const allocated = Math.min(remaining, creditRemaining);
        paymentAllocations[credit.id] = (paymentAllocations[credit.id] || 0) + allocated;
        remaining -= allocated;
        paidCreditSaleIds.push(credit.id);
        credit.paidAmount = (credit.paidAmount || 0) + allocated;
        if (credit.paidAmount >= (credit.total || 0)) {
            credit.status = 'paid';
        }
    }

    clients[index].debt = Math.max(0, (clients[index].debt || 0) - amount);
    saveClients();
    saveSales();

    const paymentRecord = {
        id: Date.now(),
        date: todayStr(),
        time: new Date().toLocaleTimeString(),
        items: [{ name: 'Pago de deuda', qty: 1, price: amount }],
        total: totalWithSurcharge,
        subtotal: amount,
        surchargePct: surchargePct,
        surchargeAmount: surchargeAmount,
        clientId: clients[index].id,
        clientName: clients[index].name,
        paymentMethod: paymentMethod,
        isDebtPayment: true,
        debtMethodLabel: methodName,
        paidCreditSaleIds: paidCreditSaleIds,
        paymentAllocations: paymentAllocations
    };

    sales.unshift(paymentRecord);
    saveSales();

    updateStats();
    renderSalesHistory();
    closeModal('pay-debt-modal');
    renderClients();
    renderClientSelect();
    alert('Pago registrado correctamente.');
}

function checkAndPayDebt() {
    const clientId = document.getElementById('pos-client-select').value;
    if (!clientId) {
        alert('Por favor, selecciona un cliente primero.');
        return;
    }
    openPayDebtModal(parseInt(clientId));
}

function checkAndDeleteClient() {
    const clientId = document.getElementById('pos-client-select').value;
    if (!clientId) {
        alert('Por favor, selecciona un cliente primero para eliminar.');
        return;
    }
    deleteClient(parseInt(clientId));
}

// --- Client History & WhatsApp ---
function getPaidAmountForCreditSale(saleId) {
    let totalPaid = 0;
    sales.forEach(s => {
        if (s.isDebtPayment && s.paidCreditSaleIds && s.paidCreditSaleIds.includes(saleId)) {
            totalPaid += (s.paymentAllocations && s.paymentAllocations[saleId]) || 0;
        }
    });
    return totalPaid;
}

function showClientHistory(clientId, showAll) {
    clientHistoryCurrentId = clientId;
    const client = clients.find(c => c.id == clientId);
    if (!client) return;

    const titleEl = document.getElementById('client-history-title');
    const contentEl = document.getElementById('client-history-content');
    const whatsappBtn = document.getElementById('btn-send-whatsapp');

    titleEl.innerText = `Historial de Fiado - ${client.name}`;

    const creditSales = sales.filter(s => s.clientId == clientId && s.paymentMethod === 'credit');
    const debtPayments = sales.filter(s => s.clientId == clientId && s.isDebtPayment);

    const combined = [
        ...creditSales.map(s => ({ ...s, _type: 'credit' })),
        ...debtPayments.map(s => ({ ...s, _type: 'payment' }))
    ].sort((a, b) => {
        const dateA = (a.date || '') + ' ' + (a.time || '');
        const dateB = (b.date || '') + ' ' + (b.time || '');
        return dateA.localeCompare(dateB);
    });

    const filtered = showAll ? combined : combined.filter(item => {
        if (item._type === 'payment') return true;
        return item.status !== 'paid';
    });

    if (filtered.length === 0) {
        contentEl.innerHTML = `<div class="client-history-empty">No hay movimientos registrados para este cliente.</div>`;
    } else {
        let html = '';
        filtered.forEach(item => {
            if (item._type === 'credit') {
                const paidAmount = getPaidAmountForCreditSale(item.id);
                const remaining = (item.total || 0) - paidAmount;
                const statusLabel = item.status === 'paid'
                    ? ' <span style="color:#10b981;">✓ PAGADO</span>'
                    : ` <span style="color:#fbbf24;">Pend: ${formatMoney(Math.max(0, remaining))}</span>`;
                const itemsText = (item.items || []).map(i => `${i.qty}x ${i.name}`).join(', ');
                html += `
                    <div class="client-history-sale" style="border-left: 3px solid #8b5cf6;">
                        <div class="meta">
                            <span>${item.date || ''} ${item.time || ''} - Compra${statusLabel}</span>
                            <span>${formatMoney(item.total || 0)}</span>
                        </div>
                        <div class="items">${itemsText || '-'}</div>
                    </div>
                `;
            } else {
                const pm = item.debtMethodLabel || item.paymentMethod.toUpperCase();
                const paidTo = (item.paidCreditSaleIds && item.paidCreditSaleIds.length > 0)
                    ? ` - Afectó ${item.paidCreditSaleIds.length} venta(s)`
                    : '';
                const surchargeInfo = (item.surchargePct && item.surchargePct > 0)
                    ? ` (Rec: ${item.surchargePct}%)`
                    : '';
                html += `
                    <div class="client-history-sale" style="border-left: 3px solid #10b981;">
                        <div class="meta">
                            <span>${item.date || ''} ${item.time || ''} - Pago${surchargeInfo}</span>
                            <span style="display:flex;flex-direction:column;align-items:flex-end;gap:2px;">
                                <span>${formatMoney(item.total || 0)}</span>
                                <span style="font-size:0.7rem;color:#10b981;font-weight:600;">${pm}</span>
                            </span>
                        </div>
                        <div class="items" style="color: #10b981;">${pm}${paidTo}</div>
                    </div>
                `;
            }
        });
        const currentDebt = client.debt || 0;
        html += `<div class="client-history-total"><span>Deuda Actual</span><span>${formatMoney(currentDebt)}</span></div>`;
        contentEl.innerHTML = html;
    }

    const toggleBtn = document.getElementById('btn-toggle-history');
    if (toggleBtn) {
        toggleBtn.innerText = showAll ? 'Ocultar pagados' : 'Mostrar todo';
        toggleBtn.onclick = () => showClientHistory(clientId, !showAll);
    }

    if (client.phone && client.phone.trim()) {
        whatsappBtn.style.display = 'flex';
    } else {
        whatsappBtn.style.display = 'none';
    }

    openModal('client-history-modal');
}

function sendWhatsAppSummary(clientId) {
    const id = clientId || clientHistoryCurrentId;
    const client = clients.find(c => c.id == id);
    if (!client) return;

    let phone = (client.phone || '').replace(/[^0-9]/g, '');
    if (!phone) {
        alert('El cliente no tiene un número de teléfono cargado.');
        return;
    }
    if (!phone.startsWith('54')) {
        phone = '54' + phone;
    }

    const allCredits = sales.filter(s => s.clientId == id && s.paymentMethod === 'credit');
    const debtPayments = sales.filter(s => s.clientId == id && s.isDebtPayment);
    const currentDebt = client.debt || 0;

    let message = `🧾 *Resumen de Cuenta - ${client.name}*\n`;
    message += `━━━━━━━━━━━━━━━\n`;
    message += `📅 *Fecha:* ${new Date().toLocaleDateString()}\n\n`;
    message += `*Movimientos:*\n`;

    const combined = [
        ...allCredits.map(s => ({ ...s, _type: 'credit' })),
        ...debtPayments.map(s => ({ ...s, _type: 'payment' }))
    ].sort((a, b) => {
        const dateA = (a.date || '') + ' ' + (a.time || '');
        const dateB = (b.date || '') + ' ' + (b.time || '');
        return dateA.localeCompare(dateB);
    });

    if (combined.length === 0) {
        message += `No hay movimientos registrados.\n`;
    } else {
        combined.forEach(item => {
            if (item._type === 'credit') {
                const paidAmount = getPaidAmountForCreditSale(item.id);
                const remaining = (item.total || 0) - paidAmount;
                const status = item.status === 'paid' ? '✓' : `Pend: ${formatMoney(Math.max(0, remaining))}`;
                const itemsText = (item.items || []).map(i => `${i.qty}x ${i.name}`).join(', ');
                message += `🛒 ${item.date || ''} - ${formatMoney(item.total || 0)} - ${itemsText || '-'} (${status})\n`;
            } else {
                const pm = item.debtMethodLabel || item.paymentMethod.toUpperCase();
                const surchargeInfo = (item.surchargePct && item.surchargePct > 0)
                    ? ` (Rec: ${item.surchargePct}%)`
                    : '';
                message += `💳 ${item.date || ''} - ${formatMoney(item.total || 0)} - ${pm}${surchargeInfo}\n`;
            }
        });
    }

    message += `\n━━━━━━━━━━━━━━━\n`;
    message += `💰 *Deuda Actual:* ${formatMoney(currentDebt)}\n`;
    message += `━━━━━━━━━━━━━━━\n`;
    message += `\nGracias por su confianza 🙌`;

    const waUrl = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank');
}

// --- Sales Logic ---
function renderSalesHistory() {
    const tbody = document.getElementById('sales-list');
    tbody.innerHTML = '';

    sales.forEach(s => {
        const badgeMap = {
            cash: { cls: 'badge-cash', text: 'EFECTIVO' },
            transfer: { cls: 'badge-transfer', text: 'TRANSFERENCIA' },
            credit: { cls: 'badge-credit', text: 'CREDITO' },
            mercadopago: { cls: 'badge-mercadopago', text: 'M. PAGO' },
            tarjeta: { cls: 'badge-tarjeta', text: 'TARJETA' },
            split: { cls: 'badge-split', text: 'DOS MÉTODOS' }
        };
        const b = s.isDebtPayment
            ? { cls: badgeMap[s.paymentMethod]?.cls || 'badge-cash', text: 'PAGO DEUDA' }
            : badgeMap[s.paymentMethod] || { cls: 'badge-cash', text: s.paymentMethod };
        const badgeClass = b.cls;
        const badgeText = b.text;
        const tr = document.createElement('tr');

        let surchargeInfo = '';
        if (s.paymentMethod === 'split' && s.paymentMethods) {
            const methodNames = { cash: 'Efectivo', transfer: 'Transfer.', mercadopago: 'M. Pago', tarjeta: 'Tarjeta', credit: 'Fiado' };
            surchargeInfo = '<br>' + s.paymentMethods.map(pm => {
                const pct = pm.surchargePct && pm.surchargePct > 0 ? ` (+${pm.surchargePct}%)` : '';
                return `<small style="color:#fbbf24;">${methodNames[pm.method] || pm.method}: $${(pm.totalWithSurcharge || pm.amount).toFixed(2)}${pct}</small>`;
            }).join('<br>');
        } else if (s.surchargePct && s.surchargePct > 0) {
            surchargeInfo = `<br><small style="color: #fbbf24;">Rec: ${s.surchargePct}% ($${(s.surchargeAmount || 0).toFixed(2)})</small>`;
        }

        const saleProfit = getSaleProfit(s);
        const profitInfo = (saleProfit !== null && !s.isDebtPayment)
            ? `<br><small style="color:#4ade80;">Ganancia: $${saleProfit.toFixed(2)}</small>`
            : '';

        tr.innerHTML = `
            <td>#${s.id}</td>
            <td>${s.date}</td>
            <td>${s.time}</td>
            <td>$${s.total.toFixed(2)}</td>
            <td>${s.clientName || 'Consumidor Final'}</td>
            <td><span class="badge ${badgeClass}">${badgeText}</span></td>
            <td>
                <div style="display:flex; justify-content:space-between; align-items:center">
                    <small>${s.items.map(i => `${i.qty}x ${i.name}`).join(', ')}${surchargeInfo}${profitInfo}</small>
                    <button class="btn-small" onclick="printTicket(${s.id})" title="Imprimir Ticket">
                        <i class="fa-solid fa-print"></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
    updateStats();
}

function updateStats() {
    // Filter sales for today
    const today = todayStr();
    const todaysSales = sales.filter(s => s.date === today);

    const count = todaysSales.length;
    const income = todaysSales.reduce((sum, s) => sum + s.total, 0);

    const countEl = document.getElementById('sales-today-count');
    const incomeEl = document.getElementById('income-today-display');

    if (countEl) countEl.innerText = count;
    if (incomeEl) incomeEl.innerText = `$${income.toFixed(2)}`;
}

// --- Utils ---
function openModal(modalId) {
    document.getElementById(modalId).style.display = 'flex';
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

// Close modal when clicking outside
window.onclick = function (event) {
    if (event.target.classList.contains('modal')) {
        event.target.style.display = 'none';
    }
}

// --- Lightbox ---
function openLightbox(imgSrc) {
    document.getElementById('lightbox-img').src = imgSrc;
    document.getElementById('lightbox-modal').style.display = 'flex';
}

function closeLightbox(event) {
    if (event && event.target !== document.getElementById('lightbox-img')) {
        document.getElementById('lightbox-modal').style.display = 'none';
    } else if (!event) {
        document.getElementById('lightbox-modal').style.display = 'none';
    }
}

function prepareNewProduct() {
    document.getElementById('prod-id').value = '';
    document.getElementById('add-product-form').reset();
    // Reset sale type fields visibility
    document.getElementById('new-prod-sale-type').value = 'unit';
    toggleSaleTypeFields();
    document.getElementById('modal-title').innerText = 'Agregar Nuevo Producto';
    document.getElementById('btn-save-prod').innerText = 'Guardar Producto';
    openModal('add-product-modal');
}

function startClock() {
    const clockEl = document.getElementById('clock');
    setInterval(() => {
        const now = new Date();
        clockEl.innerText = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }, 1000);
}

// --- Import / Export Logic ---
function exportData(type) {
    if (sales.length === 0) {
        alert('No hay ventas para exportar');
        return;
    }

    const dataCopy = sales.map(s => ({
        ID: s.id,
        Fecha: s.date,
        Hora: s.time,
        Items: s.items.map(i => `${i.qty}x ${i.name}`).join(', '),
        Total: s.total
    }));

    if (type === 'json') {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(sales, null, 2));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href", dataStr);
        downloadAnchorNode.setAttribute("download", "ventas_kioscoflow.json");
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
    } else if (type === 'excel') {
        if (typeof XLSX === 'undefined') { alert('Librería Excel no cargada'); return; }
        const ws = XLSX.utils.json_to_sheet(dataCopy);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Ventas");
        XLSX.writeFile(wb, "ventas_kioscoflow.xlsx");
    }
}

function importData(input) {
    const file = input.files[0];
    if (!file) return;

    const reader = new FileReader();

    if (file.name.endsWith('.json')) {
        reader.onload = function (e) {
            try {
                const importedSales = JSON.parse(e.target.result);
                mergeSales(importedSales);
            } catch (err) {
                alert('Error al leer JSON');
                console.error(err);
            }
        };
        reader.readAsText(file);
    } else if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        reader.onload = function (e) {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                const jsonData = XLSX.utils.sheet_to_json(firstSheet);

                // Map Excel columns back to App structure
                const mappedSales = jsonData.map(row => {
                    // Reconstruct items from string "1x A, 2x B"
                    let parsedItems = [];
                    if (row.Items && typeof row.Items === 'string') {
                        parsedItems = row.Items.split(', ').map(itemStr => {
                            const parts = itemStr.split('x '); // Try splitting by 'x '
                            if (parts.length >= 2) {
                                // parts[0] is qty, parts[1] (and others if name has x) is name
                                return {
                                    qty: parseInt(parts[0]) || 1,
                                    name: parts.slice(1).join('x '), // Join back if name had 'x '
                                    price: 0 // Price per item is lost in this simple format, setting 0
                                };
                            }
                            return { qty: 1, name: itemStr, price: 0 };
                        });
                    }

                    return {
                        id: row.ID || Date.now(),
                        date: row.Fecha || new Date().toLocaleDateString(),
                        time: row.Hora || '00:00:00',
                        total: row.Total || 0,
                        items: parsedItems
                    };
                });

                mergeSales(mappedSales);
            } catch (err) {
                alert('Error al leer Excel');
                console.error(err);
            }
        };
        reader.readAsArrayBuffer(file);
    }

    input.value = '';
}

// --- Full Backup / Restore ---
function exportFullBackup() {
    const backup = {
        _version: 1,
        _app: 'DelaCocinaalAsador',
        _exportedAt: new Date().toISOString(),
        products: products,
        sales: sales,
        clients: clients,
cashClosures: cashClosures,
        surchargeConfig: surchargeConfig,
        labelConfig: labelConfig
    };

    const dateStr = new Date().toISOString().slice(0, 10);
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup, null, 2));
    const a = document.createElement('a');
    a.setAttribute('href', dataStr);
    a.setAttribute('download', `backup_completo_${dateStr}.json`);
    document.body.appendChild(a);
    a.click();
    a.remove();
}

let _pendingRestoreData = null;

function importFullBackup(input) {
    const file = input.files[0];
    if (!file) return;
    input.value = '';

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = JSON.parse(e.target.result);

            // Validate it's a full backup
            if (!data._app || data._app !== 'DelaCocinaalAsador') {
                alert('❌ El archivo no es un backup válido de esta aplicación.\n\nAsegurate de usar un archivo generado por "Backup Completo".');
                return;
            }

            _pendingRestoreData = data;
            document.getElementById('restore-filename').innerText = file.name;

            const confirmBtn = document.getElementById('btn-confirm-restore');
            confirmBtn.onclick = function () {
                applyFullRestore(_pendingRestoreData);
                closeModal('restore-confirm-modal');
            };

            openModal('restore-confirm-modal');
        } catch (err) {
            alert('❌ Error al leer el archivo de backup. Verificá que sea un JSON válido.');
            console.error(err);
        }
    };
    reader.readAsText(file);
}

function applyFullRestore(data) {
    if (Array.isArray(data.products))     { products = data.products;           localStorage.setItem('kiosco_products',       JSON.stringify(products)); }
    if (Array.isArray(data.sales))        { sales = data.sales;                 localStorage.setItem('kiosco_sales',          JSON.stringify(sales)); }
    if (Array.isArray(data.clients))      { clients = data.clients;             localStorage.setItem('kiosco_clients',        JSON.stringify(clients)); }
    if (Array.isArray(data.cashClosures)) { cashClosures = data.cashClosures;   localStorage.setItem('kiosco_cash_closures',  JSON.stringify(cashClosures)); }
if (data.surchargeConfig && typeof data.surchargeConfig === 'object') {
        surchargeConfig = data.surchargeConfig;
        localStorage.setItem('kiosco_surcharge_config', JSON.stringify(surchargeConfig));
    }
    if (data.labelConfig && typeof data.labelConfig === 'object') {
        labelConfig = { ...DEFAULT_LABEL_CONFIG, ...data.labelConfig };
        localStorage.setItem('kiosco_label_config', JSON.stringify(labelConfig));
    }

    // Refresh all views
    renderProducts('all');
    renderInventory();
    renderSalesHistory();
    renderClients();
    renderClientSelect();
    renderCashClosure();
    updateStats();
    updateSurchargeLabels();
    renderLabelPanel();

    alert('✅ Backup restaurado correctamente.\n\nTodos los datos han sido recuperados.');
}

function mergeSales(importedSales) {
    let count = 0;
    if (!Array.isArray(importedSales)) { alert('Formato inválido'); return; }

    importedSales.forEach(impSale => {
        if (!sales.find(s => s.id === impSale.id)) {
            sales.push(impSale);
            count++;
        }
    });

    // Sort descending
    sales.sort((a, b) => b.id - a.id);
    saveSales();
    renderSalesHistory();
    alert(`Se importaron ${count} ventas nuevas.`);
}

// --- Ticket Printing ---
function printTicket(saleId) {
    const sale = sales.find(s => s.id === saleId);
    if (!sale) return;

    const ticketMethodMap = {
        cash: 'EFECTIVO',
        transfer: 'TRANSFERENCIA',
        credit: '** A CUENTA / FIADO **',
        mercadopago: 'MERCADO PAGO',
        tarjeta: 'TARJETA'
    };

    let methodLabel = '';
    let splitMethodsHtml = '';

    if (sale.isDebtPayment) {
        methodLabel = `PAGO DEUDA (${ticketMethodMap[sale.paymentMethod] || ''})`;
    } else if (sale.paymentMethod === 'split' && sale.paymentMethods) {
        methodLabel = '--- DOS MÉTODOS DE PAGO ---';
        splitMethodsHtml = sale.paymentMethods.map(pm => {
            const name = ticketMethodMap[pm.method] || pm.method.toUpperCase();
            const line = `  ${name}: $${pm.amount.toFixed(2)}`;
            const surchargeLine = (pm.surchargePct && pm.surchargePct > 0)
                ? `\n  Recargo (${pm.surchargePct}%): $${(pm.surchargeAmount || 0).toFixed(2)}`
                : '';
            return `<div style="font-size:0.85em; margin-bottom:4px;">${line}${surchargeLine ? `<br>${surchargeLine}` : ''}</div>`;
        }).join('');
    } else {
        methodLabel = ticketMethodMap[sale.paymentMethod] || '';
    }

    const itemsHtml = sale.items.map(item =>
        `<div class="item"><span>${item.qty} ${item.name}</span><span>$${(item.price * item.qty).toFixed(2)}</span></div>`
    ).join('');

    let adjustmentsHtml = '';
    if (sale.rounding && sale.rounding.amount !== 0) {
        const rLabel = sale.rounding.mode === 'up' ? 'Hacia arriba' : sale.rounding.mode === 'down' ? 'Hacia abajo' : 'Cercano';
        adjustmentsHtml += `<div class="item"><span>Redondeo (${rLabel}, $${sale.rounding.multiple})</span><span>${sale.rounding.amount >= 0 ? '+' : ''}$${sale.rounding.amount.toFixed(2)}</span></div>`;
    }
    if (sale.bonification && sale.bonification.discount > 0) {
        const bLabel = sale.bonification.type === 'fixed' ? `$${sale.bonification.value} fijo` : `${sale.bonification.value}%`;
        adjustmentsHtml += `<div class="item"><span>Bonificación (${bLabel})</span><span>-$${sale.bonification.discount.toFixed(2)}</span></div>`;
    }

    const surchargeHtml = (sale.paymentMethod === 'split')
        ? splitMethodsHtml
        : (sale.surchargePct && sale.surchargePct > 0)
            ? `<div class="item"><span>Recargo (${sale.surchargePct}%)</span><span>$${(sale.surchargeAmount || 0).toFixed(2)}</span></div>`
            : '';

    const ticketHtml = `
        <html><head><title>Ticket de Venta</title>
        <style>
            body { font-family: "Courier New", monospace; width: 280px; margin: 0 auto; padding: 10px; color: #000; background: #fff; }
            .header { text-align: center; margin-bottom: 20px; border-bottom: 1px dashed #000; padding-bottom: 10px; }
            .item { display: flex; justify-content: space-between; margin-bottom: 5px; font-size: 0.9em; }
            .total { border-top: 1px dashed #000; padding-top: 10px; margin-top: 10px; font-weight: bold; text-align: right; }
            .footer { text-align: center; margin-top: 20px; font-size: 0.8em; }
        </style></head><body>
        <div class="header">
            <h3>${escapeHtml(getKioskName())}</h3>
            <p>${sale.date} - ${sale.time}</p>
            <p>Ticket #${sale.id}</p>
            <p>Cliente: ${sale.clientName || 'Consumidor Final'}</p>
            ${methodLabel ? `<p><strong>${methodLabel}</strong></p>` : ''}
        </div>
        ${itemsHtml}
        <div class="item" style="border-top:1px dashed #000; padding-top:5px; margin-top:5px;"><span><strong>Subtotal</strong></span><span><strong>$${sale.subtotal.toFixed(2)}</strong></span></div>
        ${adjustmentsHtml}
        ${surchargeHtml}
        <div class="total">TOTAL: $${sale.total.toFixed(2)}</div>
        <div class="footer">Gracias por su compra!</div>
    </body></html>`;

    // Usar iframe oculto para evitar bloqueo de popups (tablets, móviles, etc.)
    const iframe = document.getElementById('print-frame');
    if (iframe) {
        iframe.parentNode.removeChild(iframe);
    }
    const frame = document.createElement('iframe');
    frame.id = 'print-frame';
    frame.style.position = 'absolute';
    frame.style.top = '-9999px';
    frame.style.left = '-9999px';
    frame.style.width = '0';
    frame.style.height = '0';
    document.body.appendChild(frame);

    frame.contentDocument.open();
    frame.contentDocument.write(ticketHtml);
    frame.contentDocument.close();

    setTimeout(() => {
        try {
            frame.contentWindow.print();
        } catch (e) {
            alert('No se pudo imprimir. Verificá que haya una impresora configurada.');
        }
    }, 500);
}

// ============================================================
//  ETIQUETAS DE GÓNDOLA
// ============================================================
const PX_PER_MM = 96 / 25.4;
const MAX_LABELS_PER_JOB = 500;

function loadLabelConfig() {
    const saved = localStorage.getItem('kiosco_label_config');
    labelConfig = { ...DEFAULT_LABEL_CONFIG };
    if (saved) {
        try {
            labelConfig = { ...labelConfig, ...JSON.parse(saved) };
        } catch (e) {
            // Config corrupta: se usan los valores por defecto
        }
    }
    if (!Number.isFinite(labelConfig.widthMm) || labelConfig.widthMm < 10 || labelConfig.widthMm > 300) labelConfig.widthMm = 50;
    if (!Number.isFinite(labelConfig.heightMm) || labelConfig.heightMm < 8 || labelConfig.heightMm > 300) labelConfig.heightMm = 30;
    labelConfig.sheetColumns = Math.min(6, Math.max(1, parseInt(labelConfig.sheetColumns, 10) || 2));
}

function persistLabelConfig() {
    localStorage.setItem('kiosco_label_config', JSON.stringify(labelConfig));
}

function onLabelPresetChange() {
    const preset = document.getElementById('label-preset').value;
    labelConfig.preset = preset;
    const def = LABEL_PRESETS[preset];
    if (def && preset !== 'custom') {
        labelConfig.widthMm = def.w;
        labelConfig.heightMm = def.h;
    }
    persistLabelConfig();
    renderLabelConfigPanel();
    renderLabelPreview();
}

function updateLabelSizeSummary() {
    const el = document.getElementById('label-size-summary');
    if (el) el.textContent = `${labelConfig.widthMm} x ${labelConfig.heightMm} mm`;
}

function onLabelSizeChange() {
    const w = parseFloat(document.getElementById('label-width').value);
    const h = parseFloat(document.getElementById('label-height').value);
    if (w >= 10 && w <= 300) labelConfig.widthMm = w;
    if (h >= 8 && h <= 300) labelConfig.heightMm = h;
    labelConfig.preset = 'custom';
    persistLabelConfig();
    updateLabelSizeSummary();
    renderLabelPreview();
}

function onLabelOptionChange() {
    labelConfig.mode = document.getElementById('label-mode').value;
    labelConfig.sheetColumns = parseInt(document.getElementById('label-columns').value, 10) || 1;
    labelConfig.showBarcode = document.getElementById('label-opt-barcode').checked;
    labelConfig.showCategory = document.getElementById('label-opt-category').checked;
    labelConfig.showDate = document.getElementById('label-opt-date').checked;
    labelConfig.priceStyle = document.getElementById('label-price-style').value;
    labelConfig.storeName = document.getElementById('label-store-name').value.trim();
    persistLabelConfig();
    renderLabelConfigPanel();
    renderLabelPreview();
}

// --- Selección de productos ---
function getLabelSelectionList() {
    return Object.keys(labelSelection)
        .filter(id => labelSelection[id] > 0)
        .map(id => {
            const product = products.find(p => String(p.id) === String(id));
            return product ? { product, copies: labelSelection[id] } : null;
        })
        .filter(Boolean);
}

function getLabelTotalCount() {
    return getLabelSelectionList().reduce((sum, item) => sum + item.copies, 0);
}

function getLabelPriceChangesToday() {
    const today = todayStr();
    return products.filter(p =>
        Array.isArray(p.priceHistory) &&
        p.priceHistory.some(h => h.date === today) &&
        p.saleType !== 'weight'
    );
}

function selectLabelPriceChangesToday() {
    const changed = getLabelPriceChangesToday();
    if (changed.length === 0) {
        alert('No hay productos con cambio de precio hoy.\n\nSe registra automáticamente cuando editás el precio de un producto en Inventario.');
        return;
    }
    labelSelection = {};
    changed.forEach(p => { labelSelection[p.id] = 1; });
    renderLabelPanel();
    alert(`${changed.length} producto(s) con cambio de precio hoy seleccionados.\n\nRevisá la lista y ajustá las copias antes de imprimir.`);
}

function selectAllLabelProducts(copies) {
    const term = (document.getElementById('label-search')?.value || '').toLowerCase().trim();
    const list = term
        ? products.filter(p => p.name.toLowerCase().includes(term) || (p.category || '').toLowerCase().includes(term) || (p.barcode || '').includes(term))
        : products;
    labelSelection = {};
    list.forEach(p => { labelSelection[p.id] = copies; });
    renderLabelPanel();
}

function clearLabelSelection() {
    labelSelection = {};
    renderLabelPanel();
}

function toggleLabelProduct(id, checked) {
    if (checked) {
        labelSelection[id] = labelSelection[id] > 0 ? labelSelection[id] : 1;
    } else {
        delete labelSelection[id];
    }
    renderLabelPanel();
}

function setLabelCopies(id, value) {
    const copies = Math.max(0, Math.min(999, parseInt(value, 10) || 0));
    if (copies === 0) {
        delete labelSelection[id];
    } else {
        labelSelection[id] = copies;
    }
    renderLabelPanel();
}

// --- Render del panel ---
function renderLabelPanel() {
    renderLabelConfigPanel();
    renderLabelProductList();
    renderLabelPreview();

    const countEl = document.getElementById('labels-print-count');
    if (countEl) countEl.textContent = getLabelTotalCount();

    const btn = document.getElementById('btn-print-labels');
    if (btn) btn.disabled = getLabelTotalCount() === 0;

    const changedEl = document.getElementById('labels-changes-count');
    if (changedEl) changedEl.textContent = getLabelPriceChangesToday().length;
}

function renderLabelConfigPanel() {
    const presetEl = document.getElementById('label-preset');
    if (!presetEl) return;

    presetEl.innerHTML = Object.keys(LABEL_PRESETS)
        .map(key => `<option value="${key}">${LABEL_PRESETS[key].label}</option>`)
        .join('');
    presetEl.value = LABEL_PRESETS[labelConfig.preset] ? labelConfig.preset : 'custom';

    document.getElementById('label-width').value = labelConfig.widthMm;
    document.getElementById('label-height').value = labelConfig.heightMm;
    document.getElementById('label-mode').value = labelConfig.mode;
    document.getElementById('label-columns').value = labelConfig.sheetColumns;
    document.getElementById('label-opt-barcode').checked = !!labelConfig.showBarcode;
    document.getElementById('label-opt-category').checked = !!labelConfig.showCategory;
    document.getElementById('label-opt-date').checked = !!labelConfig.showDate;
    document.getElementById('label-price-style').value = labelConfig.priceStyle;
    document.getElementById('label-store-name').value = labelConfig.storeName || '';

    document.getElementById('label-size-summary').textContent =
        `${labelConfig.widthMm} x ${labelConfig.heightMm} mm`;
    document.getElementById('label-columns').disabled = labelConfig.mode !== 'sheet';
    document.getElementById('label-mode-hint').textContent = labelConfig.mode === 'roll'
        ? '1 etiqueta por página. Configurá el rollo en el driver con la medida exacta.'
        : 'Varias etiquetas por hoja A4. Se recortan con cutter o cuchilla.';
}

function renderLabelProductList() {
    const tbody = document.getElementById('labels-list');
    if (!tbody) return;

    const term = (document.getElementById('label-search')?.value || '').toLowerCase().trim();
    const list = term
        ? products.filter(p => p.name.toLowerCase().includes(term) || (p.category || '').toLowerCase().includes(term) || (p.barcode || '').includes(term))
        : products;

    if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color: #94a3b8;">No hay productos</td></tr>';
        return;
    }

    const changedToday = getLabelPriceChangesToday().map(p => p.id);

    tbody.innerHTML = list.map(p => {
        const isWeight = p.saleType === 'weight';
        const copies = labelSelection[p.id] || 0;
        const price = isWeight ? (p.pricePerKg || 0) : (p.price || 0);
        const lastChange = Array.isArray(p.priceHistory) && p.priceHistory.length > 0 ? p.priceHistory[0] : null;
        const changedBadge = changedToday.includes(p.id)
            ? `<span class="label-flag label-flag-today" title="Cambió el ${lastChange.date}">HOY</span>`
            : '';
        const historyBadge = lastChange && !changedToday.includes(p.id)
            ? `<span class="label-flag" title="Último cambio: ${formatMoney(lastChange.from)} → ${formatMoney(lastChange.to)} el ${lastChange.date}">${lastChange.date}</span>`
            : '';
        const badCode = labelConfig.showBarcode && isBarcodeEanValid(p.barcode) === false
            ? '<span class="label-flag label-flag-bad" title="El código de barras no es un EAN-13 válido (dígito verificador incorrecto). Se imprimirá como CODE128, que algunos lectores pueden no reconocer como EAN-13.">EAN INVÁLIDO</span>'
            : '';

        return `
            <tr class="${copies > 0 ? 'label-row-active' : ''}">
                <td style="text-align:center;">
                    <input type="checkbox" class="label-check" ${copies > 0 ? 'checked' : ''}
                        onchange="toggleLabelProduct('${p.id}', this.checked)">
                </td>
                <td>${p.emoji || ''} ${escapeHtml(p.name)} ${changedBadge}${historyBadge}${badCode}</td>
                <td>${escapeHtml(p.category || '—')}</td>
                <td style="white-space:nowrap;">${formatMoney(price)}${isWeight ? '/kg' : ''}</td>
                <td>${escapeHtml(p.barcode || '—')}</td>
                <td style="text-align:center;">
                    <input type="number" class="label-copies" min="0" max="999" value="${copies}"
                        onchange="setLabelCopies('${p.id}', this.value)" oninput="setLabelCopies('${p.id}', this.value)">
                </td>
            </tr>`;
    }).join('');
}

function filterLabelProducts() {
    renderLabelProductList();
}

// --- Generación de la etiqueta ---
function escapeHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Valida el dígito verificador de un EAN-13. Devuelve null si no es un EAN-13.
function isBarcodeEanValid(code) {
    const clean = String(code || '').trim();
    if (!/^\d{13}$/.test(clean)) return null;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
        const d = Number(clean[i]);
        sum += i % 2 === 0 ? d : d * 3;
    }
    return (10 - (sum % 10)) % 10 === Number(clean[12]);
}

function getBarcodeFormats(code) {
    const clean = String(code || '').trim();
    const formats = [];
    // Se valida el dígito verificador acá y no dejándolo al try/catch de JsBarcode:
    // ese error viene sin nombre ni mensaje ("undefined"), así que no se puede
    // distinguir de otros fallos. Con esta decisión, el aviso "EAN INVÁLIDO" de la
    // tabla y la simbología realmente impresa nunca se contradicen.
    if (/^\d{13}$/.test(clean) && isBarcodeEanValid(clean)) formats.push('EAN13');
    formats.push('CODE128');
    return formats;
}

function buildBarcodeSvg(code, widthMm, heightMm) {
    if (!code || typeof JsBarcode === 'undefined') return '';
    const clean = String(code).trim();
    if (!clean) return '';

    for (const format of getBarcodeFormats(clean)) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        try {
            JsBarcode(svg, clean, {
                format: format,
                width: 1,
                height: 30,
                displayValue: true,
                margin: 0,
                textMargin: 1,
                font: 'Arial',
                fontSize: 10,
                background: '#ffffff',
                lineColor: '#000000'
            });
        } catch (e) {
            // EAN-13 con dígito verificador incorrecto: reintenta como CODE128
            continue;
        }
        svg.style.width = widthMm + 'mm';
        svg.style.height = heightMm + 'mm';
        svg.style.display = 'block';
        svg.style.margin = '0 auto';
        return svg.outerHTML;
    }
    return '';
}

function getLabelPriceText(product) {
    const isWeight = product.saleType === 'weight';
    const value = isWeight ? (product.pricePerKg || 0) : (product.price || 0);
    return {
        amount: '$' + value.toFixed(2),
        unit: isWeight ? '/kg' : ''
    };
}

function round2(n) {
    return Math.round(n * 100) / 100;
}

function buildLabelCss(cfg, scope) {
    const h = cfg.heightMm;
    const pad = h < 24 ? 0.9 : 1.2;
    const storeSize = Math.max(1.8, h * 0.075);
    const nameSize = Math.max(2.4, h * 0.105);
    const catSize = Math.max(1.6, h * 0.065);
    const dateSize = Math.max(1.4, h * 0.058);
    const barcodeHeight = cfg.showBarcode ? round2(Math.max(4.5, h * 0.26)) : 0;

    // El alto del precio se ajusta a lo que queda libre. Con un porcentaje fijo
    // el estilo "gigante" desbordaba los presets chicos (33x20, 29x21) y el
    // borde de la etiqueta recortaba la fecha o el código de barras.
    const reserved = pad * 2
        + nameSize * 2 * 1.05
        + (cfg.storeName ? storeSize * 1.25 : 0)
        + (cfg.showCategory ? catSize * 1.15 : 0)
        + (cfg.showDate ? dateSize * 1.15 : 0)
        + barcodeHeight;
    const wanted = cfg.priceStyle === 'huge' ? Math.max(5, h * 0.30) : Math.max(4, h * 0.23);
    const priceSize = Math.max(3.2, Math.min(wanted, h - reserved));

    return `
${scope} {
    display: flex; flex-direction: column; justify-content: space-between;
    box-sizing: border-box; padding: ${pad}mm ${pad}mm;
    background: #fff; color: #000; overflow: hidden;
    font-family: Arial, Helvetica, sans-serif; text-align: left;
}
${scope} .lbl-store { font-size: ${storeSize}mm; font-weight: 700; letter-spacing: .15mm; text-transform: uppercase; }
${scope} .lbl-name {
    font-size: ${nameSize}mm; font-weight: 700; line-height: 1.05;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
${scope} .lbl-cat { font-size: ${catSize}mm; line-height: 1.1; }
${scope} .lbl-price {
    font-size: ${priceSize}mm; font-weight: 800; line-height: 1;
    white-space: nowrap; display: flex; align-items: baseline; gap: .6mm;
}
${scope} .lbl-price .lbl-unit { font-size: ${Math.max(1.6, priceSize * 0.35)}mm; font-weight: 700; }
${scope} .lbl-bar { text-align: center; line-height: 0; }
${scope} .lbl-date { font-size: ${dateSize}mm; text-align: right; line-height: 1.1; }
`;
}

function buildLabelInnerHtml(product, cfg) {
    const price = getLabelPriceText(product);
    const barcodeWidth = Math.max(10, cfg.widthMm - (cfg.heightMm < 24 ? 1.8 : 2.4));
    const name = escapeHtml(product.name);

    const storeHtml = cfg.storeName ? `<div class="lbl-store">${escapeHtml(cfg.storeName)}</div>` : '';
    const catHtml = cfg.showCategory && product.category ? `<div class="lbl-cat">${escapeHtml(product.category)}</div>` : '';
    const barHtml = cfg.showBarcode ? `<div class="lbl-bar">${buildBarcodeSvg(product.barcode, round2(barcodeWidth), round2(Math.max(4.5, cfg.heightMm * 0.26)))}</div>` : '';
    const dateHtml = cfg.showDate ? `<div class="lbl-date">${todayStr()}</div>` : '';

    return `
${storeHtml}
<div class="lbl-name">${name}</div>
<div class="lbl-price"><span>${price.amount}</span>${price.unit ? `<span class="lbl-unit">${price.unit}</span>` : ''}</div>
${catHtml}
${barHtml}
${dateHtml}`;
}

// --- Vista previa ---
function renderLabelPreview() {
    const box = document.getElementById('labels-preview-box');
    if (!box) return;

    const selected = getLabelSelectionList();
    const source = selected.length > 0 ? selected[0].product : products[0];

    if (!source) {
        box.innerHTML = '<p style="color:#94a3b8; font-size:0.8rem;">Cargá productos en Inventario para ver la vista previa.</p>';
        return;
    }

    const w = labelConfig.widthMm * PX_PER_MM;
    const h = labelConfig.heightMm * PX_PER_MM;
    const availableW = (box.clientWidth || 240) - 8;
    const availableH = 300;
    const scale = Math.min(3.2, availableW / w, availableH / h);

    box.innerHTML = `
<style>${buildLabelCss(labelConfig, '.label-preview-inner')}</style>
<div style="width:${w * scale}px;height:${h * scale}px;margin:0 auto;">
    <div class="label-preview-inner" style="width:${w}px;height:${h}px;transform:scale(${scale});transform-origin:top left;box-shadow:0 4px 14px rgba(0,0,0,.35);">
        ${buildLabelInnerHtml(source, labelConfig)}
    </div>
</div>
<p style="text-align:center;color:#94a3b8;font-size:0.72rem;margin-top:10px;">
    ${source.name}
</p>`;
}

// --- Impresión ---
function printHtmlDocument(html) {
    const old = document.getElementById('print-frame');
    if (old) old.parentNode.removeChild(old);

    const frame = document.createElement('iframe');
    frame.id = 'print-frame';
    frame.style.position = 'absolute';
    frame.style.top = '-9999px';
    frame.style.left = '-9999px';
    frame.style.width = '0';
    frame.style.height = '0';
    document.body.appendChild(frame);

    frame.contentDocument.open();
    frame.contentDocument.write(html);
    frame.contentDocument.close();

    setTimeout(() => {
        try {
            frame.contentWindow.print();
        } catch (e) {
            alert('No se pudo imprimir. Verificá que haya una impresora configurada.');
        }
    }, 600);
}

function buildLabelsPrintHtml(items, cfg) {
    const isRoll = cfg.mode === 'roll';

    let labelsHtml = '';
    items.forEach(({ product, copies }) => {
        const inner = buildLabelInnerHtml(product, cfg);
        for (let i = 0; i < copies; i++) {
            labelsHtml += `<div class="label">${inner}</div>`;
        }
    });

    const pageRule = isRoll
        ? `@page { size: ${cfg.widthMm}mm ${cfg.heightMm}mm; margin: 0; }`
        : `@page { size: A4; margin: 6mm; }`;

    const layoutCss = isRoll
        ? `html, body { margin: 0; padding: 0; width: ${cfg.widthMm}mm; background: #fff; }
           .label { width: ${cfg.widthMm}mm; height: ${cfg.heightMm}mm;
                    page-break-inside: avoid; break-inside: avoid;
                    page-break-after: always; break-after: page; }
           .label:last-child { page-break-after: auto; break-after: auto; }`
        : `html, body { margin: 0; padding: 0; background: #fff; }
           .sheet { display: grid; grid-template-columns: repeat(${cfg.sheetColumns}, ${cfg.widthMm}mm);
                    gap: 2mm; align-content: start; }
           .label { width: ${cfg.widthMm}mm; height: ${cfg.heightMm}mm;
                    outline: .2mm dashed #999; outline-offset: -.2mm;
                    page-break-inside: avoid; break-inside: avoid; }`;

    return `<html><head><title>Etiquetas</title><style>
        ${pageRule}
        * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        ${layoutCss}
        ${buildLabelCss(cfg, '.label')}
    </style></head><body>
        <div class="${isRoll ? '' : 'sheet'}">${labelsHtml}</div>
    </body></html>`;
}

function printSelectedLabels() {
    const selected = getLabelSelectionList();
    if (selected.length === 0) {
        alert('Seleccioná al menos un producto y la cantidad de copias.');
        return;
    }

    const total = getLabelTotalCount();
    if (total > MAX_LABELS_PER_JOB) {
        alert(`Son ${total} etiquetas, supera el máximo de ${MAX_LABELS_PER_JOB} por tanda.\n\nDividilo en varias impresiones para no trabar el navegador.`);
        return;
    }

    const hasBarcodeNeeded = labelConfig.showBarcode && selected.some(s => s.product.barcode);
    if (hasBarcodeNeeded && typeof JsBarcode === 'undefined') {
        if (!confirm('No se pudo cargar la librería de código de barras (¿sin internet?).\n\n¿Imprimir igual SIN los códigos de barras?')) return;
    }

    printHtmlDocument(buildLabelsPrintHtml(selected, labelConfig));
}

function printLabelCalibration() {
    const cfg = { ...labelConfig, showCategory: false, showDate: false, showBarcode: false };
    const isRoll = cfg.mode === 'roll';
    const markSize = Math.max(2.5, cfg.heightMm * 0.18);

    let labels = '';
    for (let i = 0; i < 10; i++) {
        labels += `
<div class="label calib">
    <span class="c tl"></span><span class="c tr"></span>
    <span class="c bl"></span><span class="c br"></span>
    <span class="cx"></span><span class="cy"></span>
    <div class="ctext">
        <b>CALIBRACIÓN ${i + 1}</b>
        <span>${cfg.widthMm} x ${cfg.heightMm} mm</span>
        <span class="hint">Si las líneas quedan al borde, el cabezal está bien alineado</span>
    </div>
</div>`;
    }

    const pageRule = isRoll
        ? `@page { size: ${cfg.widthMm}mm ${cfg.heightMm}mm; margin: 0; }`
        : `@page { size: A4; margin: 6mm; }`;

    const layoutCss = isRoll
        ? `html, body { margin:0; padding:0; width:${cfg.widthMm}mm; background:#fff; }
           .label { width:${cfg.widthMm}mm; height:${cfg.heightMm}mm; page-break-after: always; break-after: page; }
           .label:last-child { page-break-after: auto; break-after: auto; }`
        : `html, body { margin:0; padding:0; background:#fff; }
           .sheet { display:grid; grid-template-columns: repeat(${cfg.sheetColumns}, ${cfg.widthMm}mm); gap:2mm; align-content:start; }
           .label { width:${cfg.widthMm}mm; height:${cfg.heightMm}mm; page-break-inside: avoid; }`;

    const html = `<html><head><title>Calibración</title><style>
        ${pageRule}
        * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        ${layoutCss}
        .label.calib { position: relative; box-sizing: border-box; overflow: hidden;
            border: .3mm solid #000; font-family: Arial, Helvetica, sans-serif; color: #000; }
        .c { position: absolute; width: ${markSize}mm; height: ${markSize}mm; }
        .c::before, .c::after { content: ""; position: absolute; background: #000; }
        .c::before { left: 0; right: 0; top: 50%; height: .25mm; }
        .c::after { top: 0; bottom: 0; left: 50%; width: .25mm; }
        .tl { top: 0; left: 0; } .tr { top: 0; right: 0; }
        .bl { bottom: 0; left: 0; } .br { bottom: 0; right: 0; }
        .cx { left: 50%; top: 50%; transform: translate(-50%,-50%);
              width: ${markSize}mm; height: ${markSize}mm; }
        .cx::before, .cx::after { content: ""; position: absolute; background: #000; }
        .cx::before { left: -1mm; right: -1mm; top: 50%; height: .2mm; }
        .cx::after { top: -1mm; bottom: -1mm; left: 50%; width: .2mm; }
        .cy { display: none; }
        .ctext { position: absolute; inset: 0; display: flex; flex-direction: column;
                 align-items: center; justify-content: center; text-align: center;
                 font-size: ${Math.max(1.6, cfg.heightMm * 0.07)}mm; line-height: 1.5; }
        .ctext b { font-size: ${Math.max(2.2, cfg.heightMm * 0.11)}mm; }
        .ctext .hint { font-size: ${Math.max(1.3, cfg.heightMm * 0.055)}mm; }
    </style></head><body>
        <div class="${isRoll ? '' : 'sheet'}">${labels}</div>
    </body></html>`;

    printHtmlDocument(html);
}

// --- Weight Sale (Balanza) Logic ---
function openWeightModal(product) {
    document.getElementById('weight-sale-form').reset();
    document.getElementById('weight-total-preview').innerText = '0.00';

    const nameField = document.getElementById('weight-prod-name');
    const priceField = document.getElementById('weight-price-kg');
    const titleEl = document.getElementById('weight-modal-title');
    const prodIdField = document.getElementById('weight-prod-id');

    if (product) {
        // Modo producto precargado (desde la grilla)
        prodIdField.value = product.id;
        nameField.value = product.name;
        nameField.readOnly = true;
        nameField.className = 'weight-field-readonly';
        priceField.value = product.pricePerKg || 0;
        priceField.readOnly = true;
        priceField.className = 'weight-field-readonly';
        titleEl.textContent = 'Vender por Peso — ' + product.name;
    } else {
        // Modo manual (desde botón "Peso")
        prodIdField.value = '';
        nameField.readOnly = false;
        nameField.className = '';
        nameField.focus();
        priceField.readOnly = false;
        priceField.className = '';
        titleEl.textContent = 'Venta por Peso';
    }

    openModal('weight-sale-modal');
    // Si hay balanza activa y producto precargado, enfocar campo peso
    if (product) {
        document.getElementById('weight-kg').focus();
    }
}

function previewWeightTotal() {
    const kg = parseFloat(document.getElementById('weight-kg').value) || 0;
    const priceKg = parseFloat(document.getElementById('weight-price-kg').value) || 0;
    document.getElementById('weight-total-preview').innerText = (kg * priceKg).toFixed(2);
}

document.addEventListener('input', function (e) {
    if (e.target.id === 'weight-kg' || e.target.id === 'weight-price-kg') {
        previewWeightTotal();
    }
});

function handleWeightSale(e) {
    e.preventDefault();
    const name = document.getElementById('weight-prod-name').value.trim();
    const kg = parseFloat(document.getElementById('weight-kg').value) || 0;
    const priceKg = parseFloat(document.getElementById('weight-price-kg').value) || 0;
    const prodId = document.getElementById('weight-prod-id').value;
    const total = kg * priceKg;

    if (!name || kg <= 0 || priceKg <= 0) {
        alert('Completa todos los campos correctamente.');
        return;
    }

    const prod = prodId ? products.find(p => p.id == prodId) : null;
    const weightItem = {
        id: prodId ? parseFloat(prodId) : Date.now() + Math.random(),
        name: `${name} (${kg.toFixed(3)} kg x $${priceKg.toFixed(2)})`,
        price: total,
        qty: 1,
        isWeightItem: true,
        kg: kg,
        costKg: (prod && prod.cost && prod.cost > 0) ? prod.cost : undefined
    };

    cart.push(weightItem);
    renderCart();
    closeModal('weight-sale-modal');
}

// --- Quick Sale (Venta Rápida / Personalizada) ---
function openQuickSaleModal() {
    document.getElementById('quick-sale-form').reset();
    document.getElementById('quick-sale-concept').focus();
    openModal('quick-sale-modal');
}

function handleQuickSale(e) {
    e.preventDefault();
    const concept = document.getElementById('quick-sale-concept').value.trim();
    const amount = parseFloat(document.getElementById('quick-sale-amount').value);

    if (!concept || !amount || amount <= 0) {
        alert('Completa todos los campos correctamente.');
        return;
    }

    const quickItem = {
        id: Date.now() + Math.random(),
        name: `${concept} (venta rápida)`,
        price: amount,
        qty: 1,
        isQuickSale: true
    };

    cart.push(quickItem);
    renderCart();
    closeModal('quick-sale-modal');
}

// --- Mobile Cart Logic ---
function toggleCartMobile() {
    const cartPanel = document.getElementById('cart-panel');
    cartPanel.classList.toggle('open');
}
