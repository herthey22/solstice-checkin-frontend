// Solstice Events Tech Summit — Check-in kiosk
// Logo rotation, QR pulse/scan, dot spinner, confetti/scatter, and the gentle
// warning pulse are all CSS-driven. This file handles: welcome text animation,
// view switching (menu / pending / success / denied), the progress bar's
// visual pacing, and the real backend check-in + polling.


// ---------- CONFIG ----------
// Stable production URL — does NOT change between deployments, unlike the
// preview URLs (those have a random hash and change every redeploy).
const API_BASE = "https://solstice-checkin-backend.vercel.app";


// ---------- 1. Animated welcome text (typewriter, cycling phrases) ----------
const welcomePhrases = [
    "WELCOME TO THE CONFERENCE",
    "3 DAYS OF TALKS, DEMOS & NETWORKING",
    "Lagos, NIGERIA — NOV 20-22"
];

const welcomeEl = document.getElementById("welcomeText");
let phraseIndex = 0;

function typePhrase(text, onDone) {
    welcomeEl.innerHTML = "";
    let i = 0;
    const interval = setInterval(() => {
        if (i >= text.length) {
            clearInterval(interval);
            setTimeout(onDone, 1600);
            return;
        }
        const span = document.createElement("span");
        span.className = "char";
        span.textContent = text[i] === " " ? "\u00A0" : text[i];
        welcomeEl.appendChild(span);
        i++;
    }, 35);
}

function cycleWelcomeText() {
    typePhrase(welcomePhrases[phraseIndex], () => {
        phraseIndex = (phraseIndex + 1) % welcomePhrases.length;
        cycleWelcomeText();
    });
}
if (welcomeEl) cycleWelcomeText();


// ---------- 2. View switching: Menu / Pending / Success / Denied ----------
const menuView = document.getElementById("menuView");
const pendingView = document.getElementById("pendingView");
const successView = document.getElementById("successView");
const deniedView = document.getElementById("deniedView");
const kioskToggleBar = document.getElementById("kioskToggleBar");
const backToMenuBtn = document.getElementById("backToMenuBtn");

const allViews = [menuView, pendingView, successView, deniedView];

function hideAllViews() {
    allViews.forEach(v => { if (v) v.hidden = true; });
}

function showMenuView() {
    hideAllViews();
    menuView.hidden = false;
    kioskToggleBar.hidden = false;
    backToMenuBtn.hidden = true;
    if (searchScene) searchScene.classList.remove("flipped");
    if (searchInput) searchInput.value = "";
    if (checkinStatus) checkinStatus.textContent = "";
}

function showPendingView(name) {
    hideAllViews();
    pendingView.hidden = false;
    kioskToggleBar.hidden = true;
    backToMenuBtn.hidden = false;
    document.getElementById("pendingName").textContent = name.toUpperCase();
    startProgress();
}

function showSuccessView(name) {
    hideAllViews();
    successView.hidden = false;
    kioskToggleBar.hidden = true;
    backToMenuBtn.hidden = false;
    document.getElementById("successName").textContent = name.toUpperCase();
}

function showDeniedView(name) {
    hideAllViews();
    deniedView.hidden = false;
    kioskToggleBar.hidden = true;
    backToMenuBtn.hidden = false;
    document.getElementById("deniedName").textContent = name.toUpperCase();
}

if (backToMenuBtn) backToMenuBtn.addEventListener("click", showMenuView);


// ---------- 3. Progress bar (visual pacing only — NOT the success trigger) ----------
let progressInterval = null;

function startProgress() {
    const fillEl = document.getElementById("progressFill");
    const percentEl = document.getElementById("progressPercent");
    let pct = 0;

    fillEl.style.width = "0%";
    percentEl.textContent = "0%";
    clearInterval(progressInterval);

    progressInterval = setInterval(() => {
        if (pct >= 95) return;
        pct += Math.floor(Math.random() * 6) + 3;
        if (pct > 95) pct = 95;
        fillEl.style.width = pct + "%";
        percentEl.textContent = pct + "%";
    }, 180);
}

function finishProgress() {
    clearInterval(progressInterval);
    const fillEl = document.getElementById("progressFill");
    const percentEl = document.getElementById("progressPercent");
    if (fillEl) fillEl.style.width = "100%";
    if (percentEl) percentEl.textContent = "100%";
}


// ---------- 4. Search card flip ----------
const searchScene = document.getElementById("searchScene");
const searchFrontFace = document.getElementById("searchFrontFace");
const backBtn = document.getElementById("backBtn");
const searchInput = document.getElementById("searchInput");

function flipToForm() {
    searchScene.classList.add("flipped");
    setTimeout(() => searchInput && searchInput.focus(), 350);
}
function flipToFront() {
    searchScene.classList.remove("flipped");
    if (searchInput) searchInput.value = "";
}

if (searchFrontFace) searchFrontFace.addEventListener("click", flipToForm);
if (backBtn) {
    backBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        flipToFront();
    });
}


// ---------- 5. QR flip + real camera scanning ----------
const qrScene = document.getElementById("qrScene");
const qrFrontFace = document.getElementById("qrFrontFace");
const qrBackBtn = document.getElementById("qrBackBtn");

let html5QrCode = null;
let scannerRunning = false;

function startQrScanner() {
    const scannerStatus = document.getElementById("scannerStatus");
    if (scannerStatus) scannerStatus.textContent = "Waiting for QR code...";

    if (typeof Html5Qrcode === "undefined") {
        if (scannerStatus) scannerStatus.textContent = "Camera library failed to load.";
        return;
    }

    html5QrCode = new Html5Qrcode("qrCameraView");

    Html5Qrcode.getCameras().then(cameras => {
        if (!cameras || cameras.length === 0) {
            if (scannerStatus) scannerStatus.textContent = "No camera found on this device.";
            return;
        }

        // Prefer a back/rear camera on phones if available.
        const camera = cameras.find(c => /back|rear|environment/i.test(c.label)) || cameras[0];

        html5QrCode.start(
            camera.id,
            { fps: 10, qrbox: { width: 130, height: 130 } },
            (decodedText) => {
                // A QR code was successfully read.
                if (scannerStatus) scannerStatus.textContent = `Scanned: ${decodedText}`;
                stopQrScanner();
                qrScene.classList.remove("flipped");
                handleCheckinAttempt(decodedText);
            },
            () => {
                // Called continuously while no QR code is found in frame —
                // intentionally left empty, this is normal/expected noise.
            }
        ).then(() => {
            scannerRunning = true;
        }).catch(() => {
            if (scannerStatus) scannerStatus.textContent = "Unable to start camera.";
        });

    }).catch(() => {
        if (scannerStatus) scannerStatus.textContent = "Camera permission denied or unavailable.";
    });
}

function stopQrScanner() {
    if (html5QrCode && scannerRunning) {
        html5QrCode.stop().then(() => {
            html5QrCode.clear();
            scannerRunning = false;
        }).catch(() => {
            scannerRunning = false;
        });
    }
}

if (qrFrontFace) {
    qrFrontFace.addEventListener("click", () => {
        qrScene.classList.add("flipped");
        startQrScanner();
    });
}
if (qrBackBtn) {
    qrBackBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        stopQrScanner();
        qrScene.classList.remove("flipped");
    });
}


// ---------- 6. Real check-in + polling (Ticket ID based) ----------
const searchForm = document.getElementById("searchForm");
const checkinStatus = document.getElementById("checkinStatus");

if (searchForm) {
    searchForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const query = searchInput.value.trim();
        if (!query) return;
        handleCheckinAttempt(query);
    });
}

async function handleCheckinAttempt(ticketId) {
    // Clean the input → always treat as Ticket ID (A001, A002...)
    const attendeeId = ticketId.trim().toUpperCase();

    try {
        const data = await fetchWithRetry(`${API_BASE}/api/checkin`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ attendeeId })
        });

        if (data.status === "denied") {
            showDeniedView(data.name || attendeeId);
            return;
        }

        // status === "pending" or "checked-in" (backend now waits for the
        // full chain before responding, so a fresh check-in often already
        // comes back "checked-in" here — the poll below will confirm it
        // near-instantly and hand off to the Success view smoothly).
        showPendingView(data.name || attendeeId);
        pollUntilCheckedIn(attendeeId, data.name || attendeeId);

    } catch (err) {
        console.error(err);
        if (checkinStatus) {
            checkinStatus.textContent = "Ticket not found or network error – please try again";
            checkinStatus.className = "checkin-status status-duplicate";
        }
    }
}

async function pollUntilCheckedIn(attendeeId, name) {
    const maxAttempts = 40;          // ~40 × 800ms = ~32 seconds max
    let attempts = 0;

    const poll = async () => {
        attempts++;
        try {
            const res = await fetch(`${API_BASE}/api/status/${attendeeId}`);
            if (!res.ok) throw new Error("Status check failed");

            const data = await res.json();

            if (data.status === "checked-in") {
                finishProgress();
                setTimeout(() => showSuccessView(name), 400);
                return;
            }

            // still pending
            if (attempts < maxAttempts) {
                setTimeout(poll, 800);
            } else {
                // timeout
                if (checkinStatus) {
                    checkinStatus.textContent = "Print is taking longer than expected…";
                }
            }
        } catch (err) {
            console.warn("Poll error:", err.message);
            if (attempts < maxAttempts) {
                setTimeout(poll, 1000);
            }
        }
    };

    poll();
}


// ---------- 7. Exit Kiosk toggle ----------
// When toggled OFF: hide the whole card, show just the background image
// (an idle/screensaver-style state). When toggled back ON: restore the card.
const kioskToggleCheckbox = document.getElementById("kioskToggle");
const mainCard = document.querySelector("main.card");

if (kioskToggleCheckbox && mainCard) {
    kioskToggleCheckbox.addEventListener("change", () => {
        if (kioskToggleCheckbox.checked) {
            mainCard.classList.remove("kiosk-hidden");
        } else {
            mainCard.classList.add("kiosk-hidden");
        }
    });
}