/*
  Karkhana edge node · ESP32 (Arduino core 2.x or 3.x)

  Reads three clip-on sensors on one machine and posts windows to the Karkhana plant API
  (POST /api/telemetry), where the server runs the same signal processing as the app:
    vib_x    accelerometer on the spindle housing   12.8 kHz, 4,096 samples (0.32 s), unit g
    current  SCT-013-030 clamp on one phase          2 kHz,   2,048 samples, unit A
    temp     K-type thermocouple via MAX31855        1 Hz,    last 64 readings, unit C

  Wiring and calibration: docs/hardware/README.md. The packets appear on the Live console
  (/live, "Device ingest") within a second of being sent.

  Libraries: WiFi, HTTPClient (bundled with the ESP32 core), Adafruit MAX31855 (Library Manager).
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <Adafruit_MAX31855.h>

// ---------- configure ----------
const char* WIFI_SSID   = "your-shop-wifi";
const char* WIFI_PASS   = "your-password";
const char* SERVER      = "https://karkhanabuild2036.vercel.app";   // or http://<laptop-ip>:3000 on the shop LAN
const char* MACHINE_ID  = "cnc-04";                                  // lowercase, digits, dashes
const float SPINDLE_RPM = 6000;                                      // nominal speed, for bearing frequencies
// spindle front bearing geometry (from the spindle maker's data): balls, ball dia mm, pitch dia mm, contact angle
const int   BRG_N = 18; const float BRG_D = 11.1, BRG_PD = 92.0, BRG_ANGLE = 15.0;

// accelerometer: analog output into GPIO36 (ADC1_CH0). For an IEPE sensor use a conditioner whose
// output is biased at mid-rail and scaled into 0-3.3 V; for an analog MEMS sensor (e.g. ADXL1002) feed it directly.
const int   PIN_VIB = 36;
const float VIB_BIAS_V = 1.65;      // output at 0 g
const float VIB_SENS_V_PER_G = 0.040; // conditioner / sensor sensitivity at the ADC pin
// current clamp: SCT-013-030 (1 V at 30 A) with a 10k/10k divider biasing it at 1.65 V, into GPIO39
const int   PIN_CT = 39;
const float CT_BIAS_V = 1.65, CT_A_PER_V = 30.0;
// thermocouple amplifier on VSPI
const int   PIN_TC_CS = 5;

const float ADC_V_PER_COUNT = 3.3f / 4095.0f;  // calibrate with a known voltage; ESP32 ADC is not perfectly linear
const uint32_t PERIOD_MS = 10000;              // one vibration window every 10 s
// --------------------------------

Adafruit_MAX31855 tc(PIN_TC_CS);
static float vib[4096];
static float amps[2048];
static float temps[64];
static int tempCount = 0;
static uint32_t lastTemp = 0, lastSend = 0;

// sample one ADC pin at a fixed rate, paced with micros() so the rate is exact on average
void sampleAt(int pin, float* out, int n, uint32_t fs, float bias, float scale) {
  const uint32_t step = 1000000UL / fs;
  uint32_t t = micros();
  for (int i = 0; i < n; i++) {
    while ((int32_t)(micros() - t) < 0) {}
    out[i] = (analogRead(pin) * ADC_V_PER_COUNT - bias) * scale;
    t += step;
  }
}

String packet(const char* channel, const char* unit, float fs, const float* x, int n, bool withBearing) {
  String s;
  s.reserve(n * 9 + 400);
  s += "{\"machineId\":\""; s += MACHINE_ID;
  s += "\",\"channel\":\""; s += channel;
  s += "\",\"unit\":\""; s += unit;
  s += "\",\"fs\":"; s += String(fs, 1);
  s += ",\"source\":\"esp32-karkhana-node\"";
  if (withBearing) {
    s += ",\"rpm\":"; s += String(SPINDLE_RPM, 0);
    s += ",\"bearing\":{\"n\":"; s += BRG_N; s += ",\"d\":"; s += String(BRG_D, 2);
    s += ",\"D\":"; s += String(BRG_PD, 2); s += ",\"contactDeg\":"; s += String(BRG_ANGLE, 1); s += "}";
  }
  s += ",\"samples\":[";
  char buf[16];
  for (int i = 0; i < n; i++) {
    snprintf(buf, sizeof(buf), i ? ",%.4f" : "%.4f", x[i]);
    s += buf;
  }
  s += "]}";
  return s;
}

bool post(const String& body) {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  http.begin(String(SERVER) + "/api/telemetry");
  http.addHeader("content-type", "application/json");
  http.setTimeout(15000);
  int code = http.POST(body);
  String resp = http.getString();
  http.end();
  Serial.printf("POST %d bytes -> %d %s\n", body.length(), code, resp.substring(0, 120).c_str());
  return code == 200;
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);   // 0-3.3 V range
  tc.begin();
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Wi-Fi");
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) { delay(500); Serial.print("."); }
  Serial.println(WiFi.status() == WL_CONNECTED ? " connected" : " not connected (will retry)");
}

void loop() {
  uint32_t now = millis();
  if (now - lastTemp >= 1000) {                 // 1 Hz thermocouple, rolling 64 readings
    lastTemp = now;
    double c = tc.readCelsius();
    if (!isnan(c)) {
      if (tempCount < 64) temps[tempCount++] = c;
      else { memmove(temps, temps + 1, 63 * sizeof(float)); temps[63] = c; }
    }
  }
  if (now - lastSend >= PERIOD_MS) {
    lastSend = now;
    if (WiFi.status() != WL_CONNECTED) WiFi.reconnect();
    sampleAt(PIN_VIB, vib, 4096, 12800, VIB_BIAS_V, 1.0f / VIB_SENS_V_PER_G);
    post(packet("vib_x", "g", 12800, vib, 4096, true));
    sampleAt(PIN_CT, amps, 2048, 2000, CT_BIAS_V, CT_A_PER_V);
    post(packet("current", "A", 2000, amps, 2048, false));
    if (tempCount == 64) post(packet("temp", "C", 1, temps, 64, false));
  }
}
