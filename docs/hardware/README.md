# Real-hardware kit: from a sensor on a machine to a tag on the floor

This guide takes one machine from bare metal to live data in Karkhana, and ends with a 30-second proof clip you can film. Everything here uses the parts and code in this repository.

- Firmware: [`firmware/esp32-karkhana/esp32-karkhana.ino`](../../firmware/esp32-karkhana/esp32-karkhana.ino)
- Device simulator (no hardware): [`scripts/device-sim.ts`](../../scripts/device-sim.ts)
- Where the data appears: `/live` → Device ingest, analysed on the server by `lib/server/telemetry.ts`

> Safety first. Current clamps go around a single phase conductor and need no electrical contact, but opening a machine's cabinet must be done by a qualified electrician with the machine isolated. Never clip a clamp around a whole cable (all phases cancel out) and never open a CT's secondary while current flows.

## 1. Parts

| Item | Example | Indicative price (₹) | Notes |
|---|---|---|---|
| Accelerometer | 100 mV/g IEPE sensor + IEPE conditioner board, or an analog MEMS sensor with ≥ 5 kHz bandwidth (ADXL1002 class) | 9,500 to 27,000 (IEPE) | ADXL345/MPU6050 boards are too slow for bearing defects (bandwidth under 2 kHz) |
| Current clamp | SCT-013-030 (30 A, 1 V output) | 489 | One on the spindle motor phase |
| Thermocouple | K-type ring or washer probe + MAX31855 board | ~600 | Under a bolt near the front bearing |
| Edge node | ESP32-WROOM-32 dev board | 499 | Any ESP32 with ADC1 pins free |
| Bias + protection | 2 × 10 kΩ, 10 µF, 3.3 V Zener or clamp diodes | ~50 | Mid-rail bias for the clamp, protects the ADC |
| Enclosure + supply | IP54 box, 5 V DIN supply, cable glands, magnet mount | ~2,500 | Coolant mist and vibration kill bare boards |

## 2. Wiring

```
            spindle housing                         machine cabinet
   ┌──────────────────────────┐            ┌──────────────────────────────┐
   │  [ACC]  (stud or magnet) │──shielded──│ IEPE conditioner ─► GPIO36   │
   │  [TC ]  (under a bolt)   │──TC wire───│ MAX31855  SCK18 SO19 CS5     │
   └──────────────────────────┘            │                              │
                                           │ SCT-013 around ONE phase     │
                                           │   jack ─► 10k/10k bias ─► GPIO39 (1.65 V centre)
                                           │ ESP32 ── Wi-Fi ─► /api/telemetry
                                           └──────────────────────────────┘
```

| Signal | ESP32 pin | Rate | Window |
|---|---|---|---|
| Vibration (analog, mid-rail biased) | GPIO36 (ADC1_CH0) | 12.8 kHz | 4,096 samples |
| Current clamp (1.65 V bias) | GPIO39 (ADC1_CH3) | 2 kHz | 2,048 samples |
| Thermocouple (MAX31855, SPI) | SCK 18, MISO 19, CS 5 | 1 Hz | last 64 readings |

Use ADC1 pins only: ADC2 is unavailable while Wi-Fi is on.

## 3. Configure and flash

1. Install the ESP32 board package in the Arduino IDE and the **Adafruit MAX31855** library.
2. In the app, sign in as the owner or supervisor, open **Machines & devices**, set the machine's bearing geometry, and create a **device key** (shown once).
3. Open `esp32-karkhana.ino` and set `WIFI_SSID`, `WIFI_PASS`, `SERVER` and `DEVICE_KEY`. The machine, speed and bearing come from the server, so the same firmware works on every machine.
4. Set `VIB_SENS_V_PER_G` to your conditioner's output sensitivity, and `VIB_BIAS_V` / `CT_BIAS_V` to the measured idle voltage at each pin.
5. Flash, open the Serial Monitor at 115200 baud, and look for `ingest … -> 200`. If Wi-Fi drops, batches are queued on flash and sent when it returns.

## 4. Calibrate (10 minutes)

- **Zero:** with the machine off, the vibration channel's RMS should be under 0.01 g. If not, correct `VIB_BIAS_V`.
- **Scale:** tap the housing gently; the peak on `/live` should rise and settle. If you have a handheld calibrator (1 g at 159.2 Hz), adjust `VIB_SENS_V_PER_G` until it reads 1.0 g.
- **Current:** compare the clamp's RMS with a clamp meter while the spindle runs at a steady load; adjust `CT_A_PER_V`.
- **ADC linearity:** the ESP32 ADC is non-linear near 0 V and 3.3 V. The mid-rail bias keeps signals in its linear middle; keep peaks under ±1.4 V.

## 5. Check it end to end

1. Open `/live` in the app. Under **Device ingest**, packets from `esp32-karkhana-node` appear with the server's features (RMS, crest, kurtosis), FFT peaks and, for vibration, the envelope at BPFO and BPFI against the noise floor.
2. No hardware yet? Run the virtual node, which sends real CWRU bearing recordings in the same format:

```
npm run sim -- --url http://localhost:3000 --key <device key> --scenario degrade
```

This learns the baseline on healthy CWRU windows, then blends in the outer-race fault: the machine goes OK → INSPECT → ATTENTION on the floor, an alert is raised and a draft job appears. Without a key it posts to the open demo endpoint instead (Live console only).

A healthy window shows the BPFO envelope near 2× the floor; the faulty bearing shows it around 40× to 50×.

## 6. The proof clip (30 seconds, shot list)

The goal is one unbroken shot that shows a physical sensor, a physical fault, and the app reacting.

| # | Shot | Seconds |
|---|---|---|
| 1 | Close-up: accelerometer magnet on a bench motor's bearing housing, ESP32 box beside it | 0 to 5 |
| 2 | Motor running with a **good** bearing; phone or laptop shows `/live`, BPFO envelope low | 5 to 12 |
| 3 | Swap to a **damaged** bearing (a used 6205 with a scored outer race, or one with a small EDM or file mark on the outer race) | 12 to 18 |
| 4 | Same shot: `/live` shows the envelope peak at BPFO rise; cut to `/floor` with the tag turning INSPECT or ATTENTION | 18 to 26 |
| 5 | Owner's phone buzzes with the WhatsApp alert | 26 to 30 |

Tips: lock exposure on the screen, film the screen and the motor in the same frame if possible, and say the time out loud at the start so the clip reads as one take. Set the bearing geometry in the firmware to the 6205 (9 balls, 7.94 mm, 39.04 mm, 0°) for a bench motor with that bearing.

## 7. From one machine to a shop

- One edge node per machine; give each a unique `MACHINE_ID`.
- The first week on each machine is the learning week: the engine builds that machine's baseline per operating state before it raises alerts.
- If Wi-Fi drops, the node skips windows and reconnects; nothing is lost on the server side. A store-and-forward buffer on an SD card is the next firmware step.
