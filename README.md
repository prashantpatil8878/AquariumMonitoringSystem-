# Smart Aquarium Web Application

Light-theme responsive web dashboard for an ESP32 aquarium project.

## Features
- Firebase Email/Password login and password reset
- Live values: temperature, pH, turbidity, flow and water level
- Historical charts using Chart.js
- Threshold-based on-screen alerts
- Pump and aerator commands, plus feeder request
- Responsive layout for phone and laptop

## 1. Create Firebase project
1. Open https://console.firebase.google.com/ and create a project.
2. In Project settings, create a Web App and copy its Firebase config.
3. Enable Authentication > Sign-in method > Email/Password.
4. In Authentication > Users, add a test user with email and password.
5. Build > Realtime Database > Create Database.
6. Paste the rules from `firebase-database-rules.json` into the Realtime Database Rules tab and publish.
7. Open `js/firebase-config.js` and replace every placeholder with the Web App config values.

The Firebase web config is intended to be present in browser code. Protect data with Authentication and Database Rules; never put service-account private keys in this folder.

## 2. Run the website locally
Because JavaScript modules are used, do not open index.html directly as a file.
- Install Visual Studio Code.
- Install the "Live Server" extension.
- Open this folder in VS Code.
- Right-click `index.html` > Open with Live Server.
- Sign in using the Firebase test user.

You can also use any local static HTTP server.

## 3. Realtime Database structure
The browser reads these paths:

```json
{
  "aquarium": {
    "live": {
      "temperature": 27.5,
      "ph": 7.2,
      "turbidity": 12,
      "flow": 2.5,
      "waterLevel": 85,
      "timestamp": 1798000000000
    },
    "history": {
      "record_1": {
        "temperature": 27.5,
        "ph": 7.2,
        "turbidity": 12,
        "flow": 2.5,
        "waterLevel": 85,
        "timestamp": 1798000000000
      }
    },
    "controls": {
      "pump": true,
      "aerator": true,
      "feedRequest": {
        "requested": false,
        "requestedAt": 0
      }
    }
  }
}
```

Values above are sample data only. `timestamp` must be Unix time in milliseconds. Sensor units: °C, pH, NTU, L/min, and percent.

## 4. Important ESP32 integration contract
- ESP32 should update `/aquarium/live` with the latest readings.
- ESP32 should append a new child under `/aquarium/history` at the chosen sample interval.
- ESP32 should listen to `/aquarium/controls/pump`, `/aquarium/controls/aerator`, and `/aquarium/controls/feedRequest`.
- After executing a feed request, ESP32 should reset `feedRequest/requested` to `false`.
- The web app's sample alert thresholds (22–30 °C, pH 6.5–8.0, turbidity >25 NTU, flow <=0, water level <25%) are demonstration defaults only. Set appropriate thresholds for the actual aquarium, species, sensors and calibration.

## 5. Hardware and safety notes
- Calibrate pH and turbidity sensors before relying on their readings.
- Confirm flow sensor pulse calibration and water-level percentage conversion.
- Never connect a 5 V signal directly to an ESP32 GPIO. Check each module's output voltage and use a divider/level shifter when needed.
- Use a suitable relay/driver and correctly rated separate supply for pump, aerator and feeder. Add safe default states and manual override logic in ESP32 firmware.
- Do not let browser control bypass low-water protection or other hardware safety interlocks.

## Current limitation
This folder implements the web application. It does not yet include ESP32 firmware. The website will show `--` until the ESP32 or test data writes to Firebase. The ESP32 must authenticate securely before writing to protected database paths. Do not make database rules public for convenience.
