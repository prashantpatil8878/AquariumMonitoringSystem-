
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getDatabase,
  ref,
  onValue,
  query,
  limitToLast,
  set
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

import { firebaseConfig } from "./firebase-config.js";

// Firebase initialization
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

const $ = (id) => document.getElementById(id);

const authScreen = $("authScreen");
const appScreen = $("appScreen");

let charts = {};
let latestReadings = null;
let historyRows = [];
let alertKeys = new Set();
let dashboardEventsBound = false;

// Authentication message
function showMessage(message, isError = true) {
  $("authMessage").textContent = message;
  $("authMessage").style.color =
    isError ? "#d14d4d" : "#23966c";
}

// Show registration screen
$("showRegisterBtn").addEventListener("click", () => {
  $("loginSection").classList.add("hidden");
  $("registerSection").classList.remove("hidden");
  showMessage("");
});

// Show login screen
$("showLoginBtn").addEventListener("click", () => {
  $("registerSection").classList.add("hidden");
  $("loginSection").classList.remove("hidden");
  showMessage("");
});

// Existing user login
$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = $("email").value.trim();
  const password = $("password").value;

  showMessage("Signing in...", false);

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    showMessage(error.message);
  }
});

// New user registration
$("registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = $("signupName").value.trim();
  const email = $("signupEmail").value.trim();
  const password = $("signupPassword").value;
  const confirmPassword = $("confirmPassword").value;

  if (!name) {
    showMessage("Please enter your full name.");
    return;
  }

  if (password.length < 6) {
    showMessage("Password must contain at least 6 characters.");
    return;
  }

  if (password !== confirmPassword) {
    showMessage("Password and Confirm Password do not match.");
    return;
  }

  const registerButton =
    $("registerForm").querySelector('button[type="submit"]');

  registerButton.disabled = true;
  registerButton.textContent = "Creating account...";

  showMessage("Please wait, creating your account...", false);

  try {
    const userCredential =
      await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

    await updateProfile(userCredential.user, {
      displayName: name
    });

    showMessage("Account created successfully!", false);

    $("registerForm").reset();

    // Firebase automatically signs in the new user.
    // onAuthStateChanged will open the dashboard.

  } catch (error) {
    let message = error.message;

    if (error.code === "auth/email-already-in-use") {
      message = "This email is already registered. Please login.";
    } else if (error.code === "auth/invalid-email") {
      message = "Please enter a valid email address.";
    } else if (error.code === "auth/weak-password") {
      message = "Please use a stronger password.";
    }

    showMessage(message);

  } finally {
    registerButton.disabled = false;
    registerButton.textContent = "Register";
  }
});

// Forgot password
$("resetPasswordBtn").addEventListener("click", async () => {
  const email = $("email").value.trim();

  if (!email) {
    showMessage("Enter your email address first.");
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);

    showMessage(
      "Password reset email sent. Check your inbox.",
      false
    );

  } catch (error) {
    showMessage(error.message);
  }
});

// Logout
$("logoutBtn").addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    alert(error.message);
  }
});

// Authentication state
onAuthStateChanged(auth, (user) => {
  if (user) {
    authScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");

    $("userEmail").textContent =
      user.displayName || user.email || "Signed in";

    startRealtimeListeners();

  } else {
    appScreen.classList.add("hidden");
    authScreen.classList.remove("hidden");

    $("loginSection").classList.remove("hidden");
    $("registerSection").classList.add("hidden");
    $("authMessage").textContent = "";
  }
});

// Sensor status
function setStatus(id, text, type) {
  const el = $(id);
  el.textContent = text;
  el.className = `status ${type}`;
}

// Convert values to numbers
function numberOrNull(value) {
  const n = Number(value);

  return value !== null &&
    value !== undefined &&
    value !== "" &&
    Number.isFinite(n)
      ? n
      : null;
}

// Render live sensor readings
function renderReadings(data) {
  latestReadings = data || {};

  const temp = numberOrNull(data?.temperature);
  const ph = numberOrNull(data?.ph);
  const turbidity = numberOrNull(data?.turbidity);
  const flow = numberOrNull(data?.flow);
  const level = numberOrNull(data?.waterLevel);

  $("temperature").textContent =
    temp === null ? "--" : `${temp.toFixed(1)} °C`;

  $("ph").textContent =
    ph === null ? "--" : ph.toFixed(2);

  $("turbidity").textContent =
    turbidity === null ? "--" : `${turbidity.toFixed(1)} NTU`;

  $("flow").textContent =
    flow === null ? "--" : `${flow.toFixed(2)} L/min`;

  $("waterLevel").textContent =
    level === null ? "--" : `${level.toFixed(0)}%`;

  $("levelBar").style.width =
    `${Math.max(0, Math.min(100, level ?? 0))}%`;

  setStatus(
    "temperatureStatus",
    temp === null ? "No data" :
      temp < 22 || temp > 30 ? "Check temperature" :
      "In configured range",
    temp === null ? "neutral" :
      temp < 22 || temp > 30 ? "warn" : "ok"
  );

  setStatus(
    "phStatus",
    ph === null ? "No data" :
      ph < 6.5 || ph > 8.0 ? "Check pH" :
      "In configured range",
    ph === null ? "neutral" :
      ph < 6.5 || ph > 8.0 ? "warn" : "ok"
  );

  setStatus(
    "turbidityStatus",
    turbidity === null ? "No data" :
      turbidity > 25 ? "Water may be cloudy" :
      "In configured range",
    turbidity === null ? "neutral" :
      turbidity > 25 ? "warn" : "ok"
  );

  setStatus(
    "flowStatus",
    flow === null ? "No data" :
      flow <= 0 ? "No flow detected" :
      "Flow detected",
    flow === null ? "neutral" :
      flow <= 0 ? "warn" : "ok"
  );

  setStatus(
    "waterLevelStatus",
    level === null ? "No data" :
      level < 25 ? "Low water level" :
      "In configured range",
    level === null ? "neutral" :
      level < 25 ? "warn" : "ok"
  );

  const timestamp = data?.timestamp;

  $("lastUpdated").textContent =
    timestamp
      ? `Updated: ${new Date(timestamp).toLocaleString()}`
      : "Latest reading received";

  generateAlerts({ temp, ph, turbidity, flow, level });
}

// Generate aquarium alerts
function generateAlerts(v) {
  const checks = [
    [
      "temperature-high-low",
      v.temp !== null && (v.temp < 22 || v.temp > 30),
      `Temperature is ${v.temp} °C. Check aquarium temperature.`
    ],
    [
      "ph-range",
      v.ph !== null && (v.ph < 6.5 || v.ph > 8.0),
      `pH is ${v.ph}. Check water quality and calibration.`
    ],
    [
      "turbidity-high",
      v.turbidity !== null && v.turbidity > 25,
      `Turbidity is ${v.turbidity} NTU. Water may be cloudy.`
    ],
    [
      "flow-zero",
      v.flow !== null && v.flow <= 0,
      "No water flow detected. Check pump and flow sensor."
    ],
    [
      "level-low",
      v.level !== null && v.level < 25,
      `Water level is ${v.level}%. Check aquarium water level.`
    ]
  ];

  for (const [key, condition, message] of checks) {
    if (condition && !alertKeys.has(key)) {
      alertKeys.add(key);
      addAlert(message);
    } else if (!condition) {
      alertKeys.delete(key);
    }
  }
}

// Add alert to screen
function addAlert(message) {
  const list = $("alertList");
  const empty = list.querySelector(".empty");

  if (empty) empty.remove();

  const item = document.createElement("div");
  item.className = "alert-item";

  const title = document.createElement("strong");
  title.textContent = "⚠ Aquarium warning";

  const body = document.createElement("div");
  body.textContent = message;

  const time = document.createElement("div");
  time.className = "alert-time";
  time.textContent = new Date().toLocaleString();

  item.append(title, body, time);
  list.prepend(item);
}

// Create chart
function createChart(canvasId, label, color) {
  const ctx = $(canvasId);

  return new Chart(ctx, {
    type: "line",

    data: {
      labels: [],
      datasets: [{
        label,
        data: [],
        borderColor: color,
        backgroundColor: color + "22",
        fill: true,
        tension: 0.3,
        pointRadius: 2
      }]
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,

      plugins: {
        legend: { display: false }
      },

      scales: {
        x: {
          ticks: {
            maxTicksLimit: 6,
            color: "#93a0ad"
          },
          grid: { display: false }
        },

        y: {
          ticks: { color: "#93a0ad" },
          grid: { color: "#edf2f6" }
        }
      }
    }
  });
}

// Initialize charts
function setupCharts() {
  charts = {
    temperature: createChart(
      "temperatureChart", "Temperature", "#e49a4a"
    ),
    ph: createChart(
      "phChart", "pH", "#8c72c8"
    ),
    turbidity: createChart(
      "turbidityChart", "Turbidity", "#3698cf"
    ),
    flow: createChart(
      "flowChart", "Flow", "#28a879"
    ),
    level: createChart(
      "levelChart", "Water level", "#24a4b7"
    )
  };

  renderCharts();
}

// Update charts
function renderCharts() {
  const count = Number($("historyRange").value || 20);
  const rows = historyRows.slice(-count);

  const labels = rows.map(r =>
    r.timestamp
      ? new Date(r.timestamp).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit"
        })
      : ""
  );

  const mapping = {
    temperature: "temperature",
    ph: "ph",
    turbidity: "turbidity",
    flow: "flow",
    level: "waterLevel"
  };

  for (const [chartKey, field] of Object.entries(mapping)) {
    if (!charts[chartKey]) continue;

    charts[chartKey].data.labels = labels;

    charts[chartKey].data.datasets[0].data =
      rows.map(r => numberOrNull(r[field]));

    charts[chartKey].update();
  }
}

// Firebase realtime listeners
function startRealtimeListeners() {
  $("connectionText").textContent = "Listening for data";
  $("connectionDot").classList.add("online");

  onValue(
    ref(db, "aquarium/live"),

    (snapshot) => {
      if (snapshot.exists()) {
        renderReadings(snapshot.val());
      } else {
        $("lastUpdated").textContent =
          "No sensor data received yet";
      }
    },

    (error) => {
      $("connectionText").textContent = "Database error";
      console.error(error);
    }
  );

  onValue(
    query(ref(db, "aquarium/history"), limitToLast(100)),

    (snapshot) => {
      const value = snapshot.val() || {};

      historyRows = Object.values(value).sort(
        (a, b) => (a.timestamp || 0) - (b.timestamp || 0)
      );

      if (!Object.keys(charts).length) {
        setupCharts();
      } else {
        renderCharts();
      }
    },

    (error) => console.error("History listener:", error)
  );

  onValue(
    ref(db, "aquarium/controls"),

    (snapshot) => {
      const controls = snapshot.val() || {};

      setControlUI("pump", !!controls.pump);
      setControlUI("aerator", !!controls.aerator);
    },

    (error) => console.error("Control listener:", error)
  );

  // Attach dashboard event handlers only once
  if (dashboardEventsBound) return;
  dashboardEventsBound = true;

  $("pumpSwitch").addEventListener("change", (event) => {
    writeControl("pump", event.target.checked);
  });

  $("aeratorSwitch").addEventListener("change", (event) => {
    writeControl("aerator", event.target.checked);
  });

  $("feedBtn").addEventListener("click", triggerFeeder);

  $("historyRange").addEventListener("change", renderCharts);

  $("clearAlertsBtn").addEventListener("click", () => {
    $("alertList").innerHTML =
      '<div class="empty">Alerts cleared on this screen.</div>';

    alertKeys.clear();
  });
}

// Update device control UI
function setControlUI(name, value) {
  const input = $(`${name}Switch`);

  input.checked = value;

  $(`${name}State`).textContent =
    value ? "ON" : "OFF";
}

// Send pump / aerator command
async function writeControl(name, value) {
  try {
    await set(
      ref(db, `aquarium/controls/${name}`),
      value
    );

  } catch (error) {
    alert(`Could not send ${name} command: ${error.message}`);

    $(`${name}Switch`).checked = !value;
  }
}

// Fish feeder command
async function triggerFeeder() {
  const button = $("feedBtn");

  button.disabled = true;
  button.textContent = "Sending…";

  try {
    await set(
      ref(db, "aquarium/controls/feedRequest"),
      {
        requested: true,
        requestedAt: Date.now()
      }
    );

    $("feederState").textContent = "Command sent";

  } catch (error) {
    alert(`Could not send feeder command: ${error.message}`);

  } finally {
    button.disabled = false;
    button.textContent = "Feed now";
  }
}
