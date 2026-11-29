/*
  Karkhana edge node v2 · ESP32 (Arduino core 2.x or 3.x)

  Reads three clip-on sensors on one machine and posts them, in one batch per interval, to
  POST /api/v1/ingest with this device's key. The server analyses every window with the product's
  DSP, learns the machine's baseline, moves its tag and raises alerts.

    vib_x    accelerometer on the spindle housing   12.8 kHz, 4,096 samples (0.32 s), unit g
    current  SCT-013-030 clamp on one phase          2 kHz,   2,048 samples, unit A
    temp     K-type thermocouple via MAX31855        1 Hz,    last 64 readings, unit C

  v2 adds:
    - device key auth (create one in the app: Machines & devices → New device key)
    - NTP time, so each window carries the moment it was measured
    - an offline queue on flash (LittleFS, up to 24 batches) that drains when Wi-Fi returns
    - health in every request (firmware, RSSI, free heap, uptime)
    - the server steers the reporting interval and can trigger an over-the-air update

  Wiring and calibration: docs/hardware/README.md.
  Libraries: WiFi, HTTPClient, HTTPUpdate, LittleFS (bundled with the ESP32 core), Adafruit MAX31855.
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <HTTPUpdate.h>
#include <WiFiClientSecure.h>
#include <LittleFS.h>
#include <SPI.h>
#include <time.h>
#include <Adafruit_MAX31855.h>

// ---------- configure ----------
const char* WIFI_SSID   = "your-shop-wifi";
const char* WIFI_PASS   = "your-password";
const char* SERVER      = "https://karkhanabuild2036.vercel.app";   // or http://<laptop-ip>:3000 on the shop LAN
const char* DEVICE_KEY  = "kk_live_xxxxxxxx_paste-the-key-shown-once";
const char* FW_VERSION  = "2.0.0";

// accelerometer: analog output into GPIO36 (ADC1_CH0), biased at mid-rail by the conditioner
const int   PIN_VIB = 36;
const float VIB_BIAS_V = 1.65;
const float VIB_SENS_V_PER_G = 0.040;
// current clamp: SCT-013-030 (1 V at 30 A) with a 10k/10k divider biasing it at 1.65 V, into GPIO39
const int   PIN_CT = 39;
const float CT_BIAS_V = 1.65, CT_A_PER_V = 30.0;
// thermocouple amplifier on VSPI
const int   PIN_TC_CS = 5;
const float ADC_V_PER_COUNT = 3.3f / 4095.0f;
const int   QUEUE_MAX = 24;
// --------------------------------

Adafruit_MAX31855 tc(PIN_TC_CS);
static float vib[4096];
static float amps[2048];
static float temps[64];
static int tempCount = 0;
static uint32_t lastTemp = 0, lastSend = 0, periodMs = 10000;

void sampleAt(int pin, float* out, int n, uint32_t fs, float bias, float scale) {
  const uint32_t step = 1000000UL / fs;
  uint32_t t = micros();
  for (int i = 0; i < n; i++) {
    while ((int32_t)(micros() - t) < 0) {}
    out[i] = (analogRead(pin) * ADC_V_PER_COUNT - bias) * scale;
    t += step;
  }
}

uint64_t nowMs() {
  struct timeval tv;
  gettimeofday(&tv, nullptr);
  return tv.tv_sec > 1700000000 ? (uint64_t)tv.tv_sec * 1000ULL + tv.tv_usec / 1000 : 0;  // 0 until NTP has synced
}

void appendPacket(String& s, const char* channel, const char* unit, float fs, const float* x, int n, uint64_t ts) {
  s += "{\"channel\":\""; s += channel; s += "\",\"unit\":\""; s += unit; s += "\",\"fs\":"; s += String(fs, 1);
  if (ts) { s += ",\"ts\":"; s += String((double)ts, 0); }
  s += ",\"samples\":[";
  char buf[16];
  for (int i = 0; i < n; i++) { snprintf(buf, sizeof(buf), i ? ",%.4f" : "%.4f", x[i]); s += buf; }
  s += "]}";
}

String batch() {
  uint64_t ts = nowMs();
  String s;
  s.reserve(4096 * 9 + 2048 * 9 + 2000);
  s += "{\"packets\":[";
  appendPacket(s, "vib_x", "g", 12800, vib, 4096, ts);
  s += ",";
  appendPacket(s, "current", "A", 2000, amps, 2048, ts);
  if (tempCount == 64) { s += ","; appendPacket(s, "temp", "C", 1, temps, 64, ts); }
  s += "],\"health\":{\"firmware\":\""; s += FW_VERSION;
  s += "\",\"rssi\":"; s += WiFi.RSSI();
  s += ",\"heapFree\":"; s += ESP.getFreeHeap();
  s += ",\"uptimeS\":"; s += millis() / 1000;
  s += ",\"intervalS\":"; s += periodMs / 1000;
  s += "}}";
  return s;
}

// returns the HTTP status (or -1) and applies the server's configuration from the response
int post(const String& body) {
  if (WiFi.status() != WL_CONNECTED) return -1;
  HTTPClient http;
  http.begin(String(SERVER) + "/api/v1/ingest");
  http.addHeader("content-type", "application/json");
  http.addHeader("authorization", String("Bearer ") + DEVICE_KEY);
  http.setTimeout(20000);
  int code = http.POST(body);
  String resp = http.getString();
  http.end();
  Serial.printf("ingest %d bytes -> %d %s\n", body.length(), code, resp.substring(0, 140).c_str());
  if (code == 200) {
    int i = resp.indexOf("\"intervalS\":");
    if (i > 0) { long v = resp.substring(i + 12).toInt(); if (v >= 2 && v <= 3600) periodMs = v * 1000; }
    int f = resp.indexOf("\"version\":\"");
    if (f > 0) {
      String ver = resp.substring(f + 11, resp.indexOf('"', f + 11));
      int u = resp.indexOf("\"url\":\"");
      if (ver.length() && ver != FW_VERSION && u > 0) {
        String url = resp.substring(u + 7, resp.indexOf('"', u + 7));
        Serial.printf("OTA: %s -> %s from %s\n", FW_VERSION, ver.c_str(), url.c_str());
        WiFiClientSecure client; client.setInsecure();   // pin the server certificate in production
        httpUpdate.update(client, url);
      }
    }
  }
  return code;
}

// offline queue: failed batches are written to flash and sent first when the link is back
void enqueue(const String& body) {
  File dir = LittleFS.open("/q");
  int n = 0; String oldest;
  for (File f = dir.openNextFile(); f; f = dir.openNextFile()) { n++; if (!oldest.length() || String(f.name()) < oldest) oldest = f.name(); }
  if (n >= QUEUE_MAX && oldest.length()) LittleFS.remove(String("/q/") + oldest);
  File f = LittleFS.open(String("/q/") + String(millis()) + ".json", FILE_WRITE);
  if (f) { f.print(body); f.close(); }
}

void drainQueue() {
  File dir = LittleFS.open("/q");
  for (File f = dir.openNextFile(); f; f = dir.openNextFile()) {
    String path = String("/q/") + f.name();
    String body = f.readString();
    f.close();
    int code = post(body);
    if (code == 200 || code == 400 || code == 413) LittleFS.remove(path);   // sent, or never sendable
    else break;                                                          // still offline or rate limited
  }
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);
  tc.begin();
  LittleFS.begin(true);
  if (!LittleFS.exists("/q")) LittleFS.mkdir("/q");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(500);
  configTime(19800, 0, "pool.ntp.org", "time.google.com");   // IST
  Serial.println(WiFi.status() == WL_CONNECTED ? "Wi-Fi connected" : "Wi-Fi not connected (will retry, data is queued)");
}

void loop() {
  uint32_t now = millis();
  if (now - lastTemp >= 1000) {
    lastTemp = now;
    double c = tc.readCelsius();
    if (!isnan(c)) {
      if (tempCount < 64) temps[tempCount++] = c;
      else { memmove(temps, temps + 1, 63 * sizeof(float)); temps[63] = c; }
    }
  }
  if (now - lastSend >= periodMs) {
    lastSend = now;
    if (WiFi.status() != WL_CONNECTED) WiFi.reconnect();
    sampleAt(PIN_VIB, vib, 4096, 12800, VIB_BIAS_V, 1.0f / VIB_SENS_V_PER_G);
    sampleAt(PIN_CT, amps, 2048, 2000, CT_BIAS_V, CT_A_PER_V);
    String body = batch();
    int code = post(body);
    if (code == 200) drainQueue();
    else if (code != 400 && code != 401 && code != 413) enqueue(body);   // keep it for later
  }
}
