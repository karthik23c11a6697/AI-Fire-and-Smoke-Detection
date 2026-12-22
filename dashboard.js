
"use strict";

/* =========================================================
   EMBERWATCH — DASHBOARD CONTROLLER
   Integrated with Flask + YOLOv8 backend
   ========================================================= */

const API = {
    status: "/api/status",
    events: "/api/events",
    evidence: "/api/evidence",
    connect: "/api/camera/connect",
    disconnect: "/api/camera/disconnect",
    start: "/api/monitor/start",
    stop: "/api/monitor/stop",
    settings: "/api/settings",
    feed: "/video_feed"
};

const state = {
    backendOnline: false,
    cameraConnected: false,
    monitoring: false,
    alertActive: false,
    events: [],
    evidence: [],
    status: {},
    chart: null,
    toastTimer: null,
    pollingTimer: null,
    startedAt: null
};

const $ = id => document.getElementById(id);

function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value ?? "—";
}

function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3200);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        throw new Error(
            data.message ||
            data.error ||
            `Request failed (${response.status})`
        );
    }

    return data;
}

/* -------------------- CLOCK -------------------- */

function updateClock() {
    const now = new Date();

    setText("clock", now.toLocaleTimeString("en-IN", {
        hour12: false
    }));

    setText("dateText", now.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    }));

    setText("monitorTimestamp", now.toLocaleTimeString("en-IN", {
        hour12: false
    }));

    setText("overviewFeedTime", now.toLocaleTimeString("en-IN", {
        hour12: false
    }));
}

/* -------------------- NAVIGATION -------------------- */

const pageTitles = {
    overview: "Overview",
    monitoring: "Live Monitoring",
    demonstration: "AI Demonstration",
    history: "Detection History",
    evidence: "Evidence Gallery",
    alerts: "Alert Center",
    health: "System Health",
    settings: "Settings"
};

function navigate(page) {
    if (!pageTitles[page]) page = "overview";

    document.querySelectorAll(".page-section").forEach(section => {
        section.classList.remove("active");
    });

    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.toggle(
            "active",
            link.dataset.page === page
        );
    });

    const target = $("page-" + page);
    if (target) target.classList.add("active");

    setText("breadcrumbTitle", pageTitles[page]);

    history.replaceState(null, "", "#" + page);

    $("sidebar")?.classList.remove("open");

    if (page === "history") loadEvents();
    if (page === "evidence") loadEvidence();
    if (page === "health") refreshStatus();
}

function setupNavigation() {
    document.querySelectorAll(".nav-link").forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();
            navigate(link.dataset.page);
        });
    });

    document.querySelectorAll("[data-go]").forEach(button => {
        button.addEventListener("click", () => {
            navigate(button.dataset.go);
        });
    });

    $("goMonitoring")?.addEventListener("click", () => {
        navigate("monitoring");
    });

    $("menuButton")?.addEventListener("click", () => {
        $("sidebar")?.classList.toggle("open");
    });

    $("notificationButton")?.addEventListener("click", () => {
        navigate("alerts");
    });

    $("connectFromOverview")?.addEventListener("click", () => {
        navigate("monitoring");
    });

    const initialPage = location.hash.replace("#", "");

    navigate(
        pageTitles[initialPage]
            ? initialPage
            : "overview"
    );

    window.addEventListener("hashchange", () => {
        const page = location.hash.replace("#", "");
        if (pageTitles[page]) navigate(page);
    });
}

/* -------------------- BACKEND STATUS -------------------- */

function updateBackendIndicator(online) {
    state.backendOnline = Boolean(online);

    const pill = document.querySelector(".system-pill");
    const dot = $("topStatusDot");

    pill?.classList.toggle("online", state.backendOnline);

    if (dot) {
        dot.style.background = state.backendOnline
            ? "var(--green)"
            : "#74839a";
    }

    setText(
        "topSystemStatus",
        state.backendOnline
            ? "Backend connected"
            : "Backend offline"
    );

    setText(
        "sidebarSystemStatus",
        state.backendOnline
            ? "Backend connected"
            : "Backend not connected"
    );

    const progress = $("systemProgress");

    if (progress) {
        progress.style.width = state.backendOnline
            ? "100%"
            : "0%";
    }
}

/* FIXED: Matches the actual Flask API response */

function normalizeStatus(data) {
    const latest = data.latest_detection || {};
    const stats = data.stats || {};

    state.cameraConnected = Boolean(data.camera_connected);
    state.monitoring = Boolean(data.monitoring);

    const detectionType = String(
        latest.class || ""
    ).toLowerCase();

    state.alertActive =
        state.monitoring &&
        ["fire", "smoke"].includes(detectionType) &&
        Number(latest.count || 0) > 0;

    state.status = {
        ...data,
        source: data.camera_source || "Not connected"
    };

    updateBackendIndicator(true);

    updateCameraUI();

    updateDetectionUI({
        detection_type: latest.class,
        confidence: latest.confidence,
        alert_active: state.alertActive
    });

    updateStats({
        total_detections: stats.total,
        fire_count: stats.fire,
        smoke_count: stats.smoke
    });

    updateComponents(data);

    setText("uptimeValue", data.uptime ?? "—");

    setText(
        "inferenceTime",
        data.inference_time_ms != null
            ? `${data.inference_time_ms} ms`
            : "—"
    );

    setText(
        "overviewSource",
        data.camera_source || "Not connected"
    );

    setText("monitorFireCount", stats.fire ?? 0);
    setText("monitorSmokeCount", stats.smoke ?? 0);
}

async function refreshStatus() {
    try {
        const data = await apiRequest(API.status);
        normalizeStatus(data);
    } catch (error) {
        console.error("Backend status error:", error);

        updateBackendIndicator(false);

        setText(
            "sidebarSystemStatus",
            "Waiting for Flask API"
        );

        setText(
            "healthSummaryTitle",
            "Backend unavailable"
        );

        setText(
            "healthSummaryText",
            "Start the integrated Flask application to receive live system status."
        );
    }
}

function updateStats(data) {
    setText(
        "totalDetections",
        data.total_detections ?? data.detection_count ?? 0
    );

    setText("fireDetections", data.fire_count ?? 0);
    setText("smokeDetections", data.smoke_count ?? 0);
}

/* -------------------- COMPONENT STATUS -------------------- */

function updateComponents(data) {
    const components = data.components || {};

    const names = {
        camera: "Camera Input",
        model: "YOLOv8 Model",
        alarm: "Audio Alarm",
        evidence: "Evidence Storage",
        sms: "SMS Service"
    };

    const container = $("overviewComponents");
    if (!container) return;

    container.innerHTML = Object.entries(names).map(([key, name]) => {
        const value = components[key];

        const online =
            value === true ||
            value === "online" ||
            value === "connected" ||
            value === "ready";

        const label = value === true
            ? "Online"
            : value === false || value == null
                ? "Offline"
                : String(value);

        return `
            <div class="component-row">
                <span class="component-symbol">✳</span>
                <span class="component-name">${escapeHTML(name)}</span>
                <span class="component-state ${online ? "online" : "offline"}">
                    ${escapeHTML(label)}
                </span>
            </div>
        `;
    }).join("");

    updateHealthCards(components);
}

function updateHealthCards(components) {
    const health = $("healthGrid");
    if (!health) return;

    const names = {
        camera: ["Camera Input", "Video source connection"],
        model: ["YOLOv8 Model", "Model loading and inference"],
        image_processing: ["Image Processing", "OpenCV frame pipeline"],
        alarm: ["Audio Alarm", "Local sound output"],
        evidence: ["Evidence Recording", "Snapshot and clip storage"],
        sms: ["SMS Notifications", "External messaging provider"]
    };

    const symbols = {
        camera: "◉",
        model: "✳",
        image_processing: "▦",
        alarm: "♬",
        evidence: "▧",
        sms: "♧"
    };

    health.innerHTML = Object.entries(names).map(([key, details]) => {
        const value = components[key];

        const online =
            value === true ||
            value === "online" ||
            value === "connected" ||
            value === "ready";

        const label = value === true
            ? "Online"
            : value === false || value == null
                ? "Offline"
                : String(value);

        return `
            <article class="panel health-item">
                <span class="health-item-icon">${symbols[key]}</span>
                <div>
                    <strong>${details[0]}</strong>
                    <span>${details[1]}</span>
                </div>
                <b class="component-state ${online ? "online" : "offline"}">
                    ${escapeHTML(label)}
                </b>
            </article>
        `;
    }).join("");

    const allOnline = Object.values(components)
        .filter(value =>
            value === true ||
            value === "online" ||
            value === "connected" ||
            value === "ready"
        ).length;

    setText(
        "healthSummaryTitle",
        `${allOnline} component(s) reporting status`
    );

    setText(
        "healthSummaryText",
        "Component availability is reported by the Flask backend."
    );
}

/* -------------------- CAMERA FEED -------------------- */

function updateCameraUI() {
    const connected = state.cameraConnected;
    const monitoring = state.monitoring;

    setText(
        "overviewCameraStatus",
        connected ? "CONNECTED" : "NOT CONNECTED"
    );

    setText(
        "monitorStatus",
        monitoring
            ? "MONITORING"
            : connected
                ? "CONNECTED"
                : "STANDBY"
    );

    if (!state.alertActive) {
        setText(
            "overviewDetectionState",
            monitoring ? "AI MONITORING ACTIVE" : "STANDBY"
        );
    }

    setText(
        "monitorOverlayStatus",
        monitoring ? "AI ANALYSIS ACTIVE" : "SYSTEM STANDBY"
    );

    $("overviewCameraStatus")?.classList.toggle(
        "online",
        connected
    );

    $("monitorStatus")?.classList.toggle(
        "online",
        monitoring || connected
    );

    const startButton = $("startMonitoring");
    const stopButton = $("stopMonitoring");

    if (startButton) {
        startButton.disabled = !connected || monitoring;
    }

    if (stopButton) {
        stopButton.disabled = !monitoring;
    }

    setText(
        "cameraControlMessage",
        monitoring
            ? "AI monitoring is running."
            : connected
                ? "Camera connected. Start monitoring when ready."
                : "Connect a camera source to begin."
    );

    setText(
        "overviewSource",
        connected
            ? (state.status.source || "Camera connected")
            : "No source selected"
    );

    const feed = $("liveFeed");
    const overviewFeed = $("overviewFeed");

    const monitorPlaceholder = $("monitorPlaceholder");
    const overviewPlaceholder = $("overviewPlaceholder");

    if (monitoring) {
        if (feed && feed.dataset.active !== "true") {
            feed.src = API.feed + "?t=" + Date.now();
            feed.dataset.active = "true";
        }

        if (overviewFeed && overviewFeed.dataset.active !== "true") {
            overviewFeed.src = API.feed + "?t=" + Date.now();
            overviewFeed.dataset.active = "true";
        }

        if (feed) feed.hidden = false;
        if (overviewFeed) overviewFeed.hidden = false;

        if (monitorPlaceholder) monitorPlaceholder.hidden = true;
        if (overviewPlaceholder) overviewPlaceholder.hidden = true;

        document.querySelectorAll(".recording-indicator").forEach(dot => {
            dot.classList.add("active");
        });
    } else {
        if (feed) {
            feed.removeAttribute("src");
            feed.dataset.active = "false";
            feed.hidden = true;
        }

        if (overviewFeed) {
            overviewFeed.removeAttribute("src");
            overviewFeed.dataset.active = "false";
            overviewFeed.hidden = true;
        }

        if (monitorPlaceholder) monitorPlaceholder.hidden = false;
        if (overviewPlaceholder) overviewPlaceholder.hidden = false;

        document.querySelectorAll(".recording-indicator").forEach(dot => {
            dot.classList.remove("active");
        });
    }
}

async function connectCamera() {
    const sourceElement = $("sourceType");
    const urlElement = $("cameraUrl");

    if (!sourceElement || !urlElement) {
        showToast("Camera controls are not available.");
        return;
    }

    const source = sourceElement.value;
    const url = urlElement.value.trim();

    if (!url) {
        showToast("Enter a camera URL or device index first.");
        urlElement.focus();
        return;
    }

    const button = $("connectCamera");

    if (button) {
        button.disabled = true;
        button.textContent = "Connecting...";
    }

    try {
        const result = await apiRequest(API.connect, {
            method: "POST",
            body: JSON.stringify({
                source_type: source,
                source: url,
                url: url
            })
        });

        showToast(
            result.message || "Camera connection request completed."
        );

        await refreshStatus();

    } catch (error) {
        showToast("Camera connection failed: " + error.message);

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "Connect Camera";
        }
    }
}

async function disconnectCamera() {
    try {
        const result = await apiRequest(API.disconnect, {
            method: "POST",
            body: JSON.stringify({})
        });

        showToast(result.message || "Camera disconnected.");

        await refreshStatus();

    } catch (error) {
        showToast(
            "Could not disconnect camera: " + error.message
        );
    }
}

async function startMonitoring() {
    try {
        const result = await apiRequest(API.start, {
            method: "POST",
            body: JSON.stringify({})
        });

        showToast(
            result.message || "Monitoring start request sent."
        );

        await refreshStatus();

    } catch (error) {
        showToast(
            "Could not start monitoring: " + error.message
        );
    }
}

async function stopMonitoring() {
    try {
        const result = await apiRequest(API.stop, {
            method: "POST",
            body: JSON.stringify({})
        });

        showToast(
            result.message || "Monitoring stop request sent."
        );

        await refreshStatus();

    } catch (error) {
        showToast(
            "Could not stop monitoring: " + error.message
        );
    }
}

/* -------------------- DETECTION DISPLAY -------------------- */

function updateDetectionUI(data) {
    const type = String(
        data.detection_type ||
        data.detected_class ||
        ""
    ).toLowerCase();

    const confidence = Number(data.confidence || 0);
    const active = Boolean(data.alert_active);

    const card = $("detectionStateCard");

    card?.classList.remove("alert", "safe");

    if (active && (type === "fire" || type === "smoke")) {
        card?.classList.add("alert");

        setText(
            "detectionStateTitle",
            type === "fire" ? "Fire detected" : "Smoke detected"
        );

        setText(
            "detectionStateText",
            "Detection reported by the YOLOv8 model."
        );

    } else if (state.monitoring) {
        card?.classList.add("safe");

        setText("detectionStateTitle", "Monitoring");

        setText(
            "detectionStateText",
            "AI analysis is running. No active detection reported."
        );

    } else {
        setText("detectionStateTitle", "Standby");

        setText(
            "detectionStateText",
            "Waiting for camera and model connection."
        );
    }

    const percentage = Math.max(
        0,
        Math.min(
            100,
            confidence <= 1
                ? confidence * 100
                : confidence
        )
    );

    setText(
        "latestConfidence",
        confidence > 0
            ? `${percentage.toFixed(1)}%`
            : "—"
    );

    const bar = $("confidenceBar");

    if (bar) {
        bar.style.width = percentage + "%";
    }

    if (active) {
        setText(
            "overviewDetectionState",
            type
                ? type.toUpperCase() + " DETECTED"
                : "ALERT ACTIVE"
        );
    }
}

/* -------------------- EVENT HISTORY -------------------- */

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}

function getEventType(event) {
    return String(
        event.type ||
        event.class_name ||
        event.detection_type ||
        "unknown"
    ).toLowerCase();
}

function getConfidence(event) {
    let value = Number(event.confidence ?? 0);

    if (value > 0 && value <= 1) {
        value *= 100;
    }

    return value;
}

function renderRecentActivity(events) {
    const container = $("recentActivity");
    if (!container) return;

    if (!events.length) {
        container.innerHTML = `
            <div class="empty-state compact-empty">
                <div class="empty-icon">⌁</div>
                <strong>No detection events yet</strong>
                <span>Events will appear here when the AI system detects fire or smoke.</span>
            </div>
        `;
        return;
    }

    container.innerHTML = events.slice(0, 5).map(event => {
        const type = getEventType(event);
        const confidence = getConfidence(event);
        const isFire = type === "fire";

        return `
            <div class="activity-item">
                <div class="activity-icon ${isFire ? "fire" : "smoke"}">
                    ${isFire ? "♨" : "≋"}
                </div>
                <div class="activity-info">
                    <strong>${escapeHTML(type.toUpperCase())} detected</strong>
                    <span>${escapeHTML(formatDate(event.timestamp || event.created_at))}</span>
                </div>
                <span class="activity-confidence">${confidence.toFixed(1)}%</span>
            </div>
        `;
    }).join("");
}

function renderHistory(events) {
    const body = $("historyRows");
    if (!body) return;

    const filter = $("historyFilter")?.value || "all";

    const filtered = events.filter(event =>
        filter === "all" || getEventType(event) === filter
    );

    setText("historyCount", `${filtered.length} event(s)`);

    if (!filtered.length) {
        body.innerHTML = `
            <tr>
                <td colspan="5" class="table-empty">
                    No matching detection events.
                </td>
            </tr>
        `;
        return;
    }

    body.innerHTML = filtered.map((event, index) => {
        const type = getEventType(event);
        const confidence = getConfidence(event);
        const isFire = type === "fire";

        return `
            <tr>
                <td>#${escapeHTML(event.id ?? index + 1)}</td>
                <td>
                    <span class="event-type">
                        <i class="event-bullet ${isFire ? "fire" : "smoke"}"></i>
                        ${escapeHTML(type.toUpperCase())}
                    </span>
                </td>
                <td>${confidence.toFixed(1)}%</td>
                <td>${escapeHTML(formatDate(event.timestamp || event.created_at))}</td>
                <td>
                    <span class="component-state ${event.status === "resolved" ? "online" : "warning"}">
                        ${escapeHTML(event.status || "Recorded")}
                    </span>
                </td>
            </tr>
        `;
    }).join("");
}

async function loadEvents() {
    try {
        const result = await apiRequest(API.events);

        const events = Array.isArray(result)
            ? result
            : (result.events || []);

        state.events = events;

        renderRecentActivity(events);
        renderHistory(events);
        updateChart(events);
        renderAlerts(events);

        setText("notificationCount", events.length);

    } catch (error) {
        console.error("Event loading error:", error);
    }
}

/* -------------------- CHART -------------------- */

function initializeChart() {
    const canvas = $("detectionChart");

    if (!canvas || !window.Chart) return;

    state.chart = new Chart(canvas, {
        type: "line",

        data: {
            labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],

            datasets: [
                {
                    label: "Fire",
                    data: [0, 0, 0, 0, 0, 0, 0],
                    borderColor: "#ff6379",
                    backgroundColor: "rgba(255,99,121,.09)",
                    fill: true,
                    tension: .38,
                    pointRadius: 3
                },
                {
                    label: "Smoke",
                    data: [0, 0, 0, 0, 0, 0, 0],
                    borderColor: "#ffad68",
                    backgroundColor: "rgba(255,173,104,.06)",
                    fill: true,
                    tension: .38,
                    pointRadius: 3
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    display: false
                },

                tooltip: {
                    backgroundColor: "#172238",
                    borderColor: "rgba(255,255,255,.1)",
                    borderWidth: 1,
                    titleColor: "#fff",
                    bodyColor: "#c8d2e0",
                    padding: 10
                }
            },

            scales: {
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        color: "#7889a0",
                        font: {
                            size: 10
                        }
                    },
                    border: {
                        display: false
                    }
                },

                y: {
                    beginAtZero: true,
                    grid: {
                        color: "rgba(150,170,200,.09)"
                    },
                    ticks: {
                        color: "#7889a0",
                        precision: 0,
                        font: {
                            size: 10
                        }
                    },
                    border: {
                        display: false
                    }
                }
            }
        }
    });
}

function updateChart(events) {
    if (!state.chart) return;

    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    const fire = Array(7).fill(0);
    const smoke = Array(7).fill(0);

    events.forEach(event => {
        const date = new Date(
            event.timestamp || event.created_at
        );

        if (Number.isNaN(date.getTime())) return;

        const index = date.getDay();
        const type = getEventType(event);

        if (type === "fire") fire[index]++;
        if (type === "smoke") smoke[index]++;
    });

    const today = new Date().getDay();

    const orderedDays = [];
    const orderedFire = [];
    const orderedSmoke = [];

    for (let i = 6; i >= 0; i--) {
        const index = (today - i + 7) % 7;

        orderedDays.push(days[index]);
        orderedFire.push(fire[index]);
        orderedSmoke.push(smoke[index]);
    }

    state.chart.data.labels = orderedDays;
    state.chart.data.datasets[0].data = orderedFire;
    state.chart.data.datasets[1].data = orderedSmoke;

    state.chart.update();
}

/* -------------------- EVIDENCE GALLERY -------------------- */

async function loadEvidence() {
    const grid = $("evidenceGrid");
    if (!grid) return;

    try {
        const result = await apiRequest(API.evidence);

        const items = Array.isArray(result)
            ? result
            : (result.evidence || []);

        state.evidence = items;

        if (!items.length) {
            grid.innerHTML = `
                <div class="panel empty-evidence">
                    <div class="empty-icon">▧</div>
                    <strong>No evidence available</strong>
                    <span>Evidence will appear after the recording module saves detection files.</span>
                </div>
            `;
            return;
        }

        grid.innerHTML = items.map(item => {
            const imageUrl =
                item.url ||
                item.image_url ||
                item.path ||
                "";

            const type = item.type || "Detection";

            return `
                <article class="panel evidence-card">
                    <img
                        src="${escapeHTML(imageUrl)}"
                        alt="${escapeHTML(type)} evidence"
                    >
                    <div class="evidence-meta">
                        <strong>${escapeHTML(type)}</strong>
                        <span>${escapeHTML(formatDate(item.timestamp || item.created_at))}</span>
                    </div>
                </article>
            `;
        }).join("");

    } catch (error) {
        console.error("Evidence loading error:", error);

        grid.innerHTML = `
            <div class="panel empty-evidence">
                <div class="empty-icon">▧</div>
                <strong>Evidence service unavailable</strong>
                <span>Connect the Flask evidence endpoint to display saved files.</span>
            </div>
        `;
    }
}

/* -------------------- SETTINGS -------------------- */

function loadLocalSettings() {
    let settings = {};

    try {
        settings = JSON.parse(
            localStorage.getItem("emberwatch-settings") || "{}"
        );
    } catch {
        settings = {};
    }

    const threshold = settings.threshold ?? 30;

    if ($("confidenceThreshold")) {
        $("confidenceThreshold").value = threshold;
    }

    setText("thresholdValue", threshold + "%");

    const alarm = settings.alarm !== false;
    const sms = settings.sms === true;

    [
        "alarmToggle",
        "alertAlarmToggle",
        "settingsAlarm"
    ].forEach(id => {
        if ($(id)) $(id).checked = alarm;
    });

    [
        "smsToggle",
        "alertSmsToggle",
        "settingsSms"
    ].forEach(id => {
        if ($(id)) $(id).checked = sms;
    });

    if ($("recipientPhone")) {
        $("recipientPhone").value = settings.phone || "";
    }
}

function saveLocalSettings() {
    const settings = {
        threshold: Number(
            $("confidenceThreshold")?.value ?? 30
        ),

        alarm: $("settingsAlarm")?.checked ?? true,

        sms: $("settingsSms")?.checked ?? false,

        phone: $("recipientPhone")?.value.trim() || ""
    };

    localStorage.setItem(
        "emberwatch-settings",
        JSON.stringify(settings)
    );

    return settings;
}

/* FIXED: Flask expects confidence, alarm_enabled, sms_enabled */

async function saveSettings() {
    const settings = saveLocalSettings();

    const backendSettings = {
        confidence: Number(settings.threshold) / 100,
        alarm_enabled: settings.alarm,
        sms_enabled: settings.sms
    };

    try {
        const result = await apiRequest(API.settings, {
            method: "POST",

            body: JSON.stringify(backendSettings)
        });

        setText(
            "settingsMessage",
            result.message || "Settings saved successfully."
        );

        showToast("Settings successfully synced with Flask.");

        await refreshStatus();

    } catch (error) {
        console.error("Settings sync error:", error);

        setText(
            "settingsMessage",
            "Backend sync failed: " + error.message
        );

        showToast("Could not sync settings with Flask.");
    }
}

function syncToggle(sourceId, targetIds) {
    const source = $(sourceId);
    if (!source) return;

    source.addEventListener("change", () => {
        targetIds.forEach(id => {
            if ($(id)) {
                $(id).checked = source.checked;
            }
        });

        saveLocalSettings();
    });
}

function setupSettings() {
    loadLocalSettings();

    $("confidenceThreshold")?.addEventListener("input", event => {
        setText(
            "thresholdValue",
            event.target.value + "%"
        );
    });

    $("saveSettings")?.addEventListener(
        "click",
        saveSettings
    );

    syncToggle("alarmToggle", [
        "alertAlarmToggle",
        "settingsAlarm"
    ]);

    syncToggle("alertAlarmToggle", [
        "alarmToggle",
        "settingsAlarm"
    ]);

    syncToggle("settingsAlarm", [
        "alarmToggle",
        "alertAlarmToggle"
    ]);

    syncToggle("smsToggle", [
        "alertSmsToggle",
        "settingsSms"
    ]);

    syncToggle("alertSmsToggle", [
        "smsToggle",
        "settingsSms"
    ]);

    syncToggle("settingsSms", [
        "smsToggle",
        "alertSmsToggle"
    ]);
}

/* -------------------- ALERTS -------------------- */

function renderAlerts(events) {
    const container = $("alertHistory");
    if (!container) return;

    const alertEvents = events.filter(event => {
        return (
            event.alert_sent ||
            event.alert_active ||
            event.notification_status
        );
    });

    if (!alertEvents.length) {
        container.innerHTML = `
            <div class="empty-state compact-empty">
                <div class="empty-icon">♧</div>
                <strong>No alerts recorded</strong>
                <span>Alert notifications will appear here when available.</span>
            </div>
        `;
        return;
    }

    container.innerHTML = alertEvents.slice(0, 10).map(event => {
        const type = getEventType(event);

        return `
            <div class="activity-item">
                <div class="activity-icon ${type === "fire" ? "fire" : "smoke"}">
                    ♧
                </div>
                <div class="activity-info">
                    <strong>${escapeHTML(type.toUpperCase())} notification</strong>
                    <span>${escapeHTML(formatDate(event.timestamp || event.created_at))}</span>
                </div>
                <span class="component-state online">Recorded</span>
            </div>
        `;
    }).join("");
}

/* -------------------- EVENT LISTENERS -------------------- */

function setupControls() {
    $("connectCamera")?.addEventListener(
        "click",
        connectCamera
    );

    $("disconnectCamera")?.addEventListener(
        "click",
        disconnectCamera
    );

    $("startMonitoring")?.addEventListener(
        "click",
        startMonitoring
    );

    $("stopMonitoring")?.addEventListener(
        "click",
        stopMonitoring
    );

    $("refreshHistory")?.addEventListener(
        "click",
        loadEvents
    );

    $("refreshEvidence")?.addEventListener(
        "click",
        loadEvidence
    );

    $("refreshHealth")?.addEventListener(
        "click",
        () => {
            refreshStatus();
            showToast("System status refreshed.");
        }
    );

    $("historyFilter")?.addEventListener("change", () => {
        renderHistory(state.events);
    });
}

/* -------------------- INITIALIZATION -------------------- */

async function initializeDashboard() {
    updateClock();

    setInterval(updateClock, 1000);

    setupNavigation();
    setupControls();
    setupSettings();
    initializeChart();

    await refreshStatus();
    await loadEvents();

    renderAlerts(state.events);

    state.pollingTimer = setInterval(async () => {
        await refreshStatus();
        await loadEvents();
    }, 3000);
}

document.addEventListener(
    "DOMContentLoaded",
    initializeDashboard
);
