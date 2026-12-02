/* ESP32 + 5 PZEM untuk Monitoring Listrik
   Pin relay dan konfigurasi PZEM dipertahankan dari kode Anda.
   Install library: PZEM004Tv30 dan ArduinoJson.
*/
#include <PZEM004Tv30.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <time.h>
#include <Preferences.h>
#include <errno.h>
#include <limits.h>

// WiFi Anda
const char* ssid = "CHANGE_ME_WIFI_SSID";
const char* password = "CHANGE_ME_WIFI_PASSWORD";
const char* API_TOKEN = "CHANGE_ME_SEMS_API_TOKEN";

// WAJIB: IP laptop/PC yang menjalankan `npm start`, bukan localhost.
// Contoh: http://192.168.1.10:3000
const char* API_BASE = "http://10.158.193.153:3000";
const char* DEVICE_ID = "esp32-pzem";

const char* API_POWER = "/api/power-readings";
const char* API_RELAY_ALL = "/api/relay/all";
const char* API_HEARTBEAT = "/api/loads/heartbeat";
const char* API_PZEM_RESET = "/api/pzem/reset";

// ============== PIN RELAY - TIDAK DIUBAH ==============
#define RELAY1_PIN 32
#define RELAY2_PIN 33
#define RELAY3_PIN 27
#define RELAY4_PIN 14
#define RELAY5_PIN 13
const int RELAY_PINS[5] = { RELAY1_PIN, RELAY2_PIN, RELAY3_PIN, RELAY4_PIN, RELAY5_PIN };

// ============== KONFIGURASI PZEM - TIDAK DIUBAH ==============
struct PZEMConfig { const char* label; int rx, tx; uint8_t addr; HardwareSerial* ser; };
PZEMConfig pzemCfg[5] = {
  { "PZEM-1", 16, 17, 0x04, &Serial1 },
  { "PZEM-2", 18, 19, 0x01, &Serial2 },
  { "PZEM-5", 21, 15, 0x05, &Serial1 },
  { "PZEM-3", 25, 26, 0x03, &Serial2 },
  { "PZEM-4", 22, 23, 0x02, &Serial1 },
};

struct PZEMData { float voltage, current, power, energy, frequency, pf; bool ok; };
PZEMData readings[5];
int relayStatus[5] = {0, 0, 0, 0, 0};

// Kirim tiap 10 detik; dashboard menandai data stale setelah 120 detik.
const unsigned long POWER_INTERVAL = 10000;
const unsigned long RELAY_INTERVAL = 3000;
const unsigned long HEARTBEAT_INTERVAL = 10000;
const unsigned long RESET_INTERVAL = 10000;
const uint8_t RESET_MAX_ATTEMPTS = 3;
const unsigned long RESET_COOLDOWN = 60000;
const unsigned long ACK_MAX_BACKOFF = 300000;
unsigned long lastPower = 0, lastRelay = 0, lastHeartbeat = 0, lastReset = 0;
uint8_t resetAttempts = 0;
uint32_t ackAttempts = 0;
unsigned long resetCooldownUntil = 0;
String resetEventTimestamp = "";
Preferences resetPrefs;

String measuredAtWib() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo, 1000)) return "";
  char value[32];
  strftime(value, sizeof(value), "%Y-%m-%dT%H:%M:%S+07:00", &timeinfo);
  return String(value);
}
uint64_t resetRequestId = 0;
bool resetHardwareDone = false;
bool resetFailureReported = false;
bool resetSensorDone[5] = { false, false, false, false, false };

void saveResetState() {
  resetPrefs.putULong64("request_id", resetRequestId);
  resetPrefs.putString("event_time", resetEventTimestamp);
  resetPrefs.putUChar("reset_try", resetAttempts);
  resetPrefs.putULong("ack_try", ackAttempts);
  resetPrefs.putBool("hw_done", resetHardwareDone);
  resetPrefs.putBool("failed_reported", resetFailureReported);
  uint8_t mask = 0; for (int i = 0; i < 5; i++) if (resetSensorDone[i]) mask |= (1 << i);
  resetPrefs.putUChar("sensor_mask", mask);
}

void loadResetState() {
  resetRequestId = resetPrefs.getULong64("request_id", 0);
  resetEventTimestamp = resetPrefs.getString("event_time", "");
  resetAttempts = resetPrefs.getUChar("reset_try", 0);
  ackAttempts = resetPrefs.getULong("ack_try", 0);
  resetHardwareDone = resetPrefs.getBool("hw_done", false);
  resetFailureReported = resetPrefs.getBool("failed_reported", false);
  uint8_t mask = resetPrefs.getUChar("sensor_mask", 0);
  for (int i = 0; i < 5; i++) resetSensorDone[i] = (mask & (1 << i)) != 0;
}

bool parseRequestId(JsonVariantConst value, uint64_t& result) {
  if (!value.is<const char*>()) return false;
  const char* text = value.as<const char*>();
  if (!text || text[0] == '\0') return false;
  uint64_t parsed = 0;
  for (size_t i = 0; text[i] != '\0'; i++) {
    if (text[i] < '0' || text[i] > '9') return false;
    uint8_t digit = text[i] - '0';
    if (parsed > (UINT64_MAX - digit) / 10) return false;
    parsed = parsed * 10 + digit;
  }
  result = parsed;
  return true;
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  Serial.print("[WiFi] Menghubungkan");
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) { delay(250); Serial.print('.'); }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) Serial.println(WiFi.localIP());
}

bool request(const String& endpoint, const char* method, const String& body, String& response) {
  if (WiFi.status() != WL_CONNECTED) return false;
  WiFiClient client;
  HTTPClient http;
  http.begin(client, String(API_BASE) + endpoint);
  http.addHeader("Authorization", String("Bearer ") + API_TOKEN);
  http.setTimeout(5000);
  int code;
  if (String(method) == "POST") { http.addHeader("Content-Type", "application/json"); code = http.POST(body); }
  else code = http.GET();
  response = code > 0 ? http.getString() : "";
  Serial.printf("[API] %s %s -> %d\n", method, endpoint.c_str(), code);
  http.end();
  return code >= 200 && code < 300;
}

void readAllPzem() {
  for (int i = 0; i < 5; i++) {
    PZEMConfig& c = pzemCfg[i];
    c.ser->end(); delay(150);
    c.ser->begin(9600, SERIAL_8N1, c.rx, c.tx); delay(300);
    PZEM004Tv30 pzem(*c.ser, c.rx, c.tx, c.addr); delay(300);
    readings[i].voltage = pzem.voltage(); readings[i].current = pzem.current();
    readings[i].power = pzem.power(); readings[i].energy = pzem.energy();
    readings[i].frequency = pzem.frequency(); readings[i].pf = pzem.pf();
    readings[i].ok = !isnan(readings[i].voltage);
    Serial.printf("%s: %s | %.1f V | %.3f A | %.1f W | %.4f kWh\n", c.label,
      readings[i].ok ? "OK" : "GAGAL", readings[i].voltage, readings[i].current,
      readings[i].power, readings[i].energy);
  }
}

void sendPowerReadings() {
  readAllPzem();
  StaticJsonDocument<1536> doc;
  doc["device_id"] = DEVICE_ID;
  String measuredAt = measuredAtWib();
  if (measuredAt.length() > 0) doc["measured_at"] = measuredAt;
  JsonArray data = doc.createNestedArray("readings");
  for (int i = 0; i < 5; i++) {
    if (!readings[i].ok) continue;
    JsonObject r = data.createNestedObject();
    r["load_id"] = i + 1; r["voltage"] = readings[i].voltage;
    r["current"] = readings[i].current; r["power"] = readings[i].power;
    r["energy"] = readings[i].energy; r["frequency"] = readings[i].frequency;
    r["power_factor"] = readings[i].pf;
  }
  if (data.size() == 0) { Serial.println("[PZEM] Tidak ada data valid, tidak dikirim."); return; }
  String body, response; serializeJson(doc, body);
  request(API_POWER, "POST", body, response);
}

void updateRelays() {
  String response;
  if (!request(API_RELAY_ALL, "GET", "", response)) return;
  StaticJsonDocument<1024> doc;
  if (deserializeJson(doc, response)) return;
  for (JsonObject row : doc["data"].as<JsonArray>()) {
    int id = row["id"] | 0; int state = row["relay_status"] | 0;
    if (id < 1 || id > 5) continue;
    relayStatus[id - 1] = state;
    // Relay Anda aktif LOW: status 1 (ON) = LOW, status 0 (OFF) = HIGH.
    digitalWrite(RELAY_PINS[id - 1], state == 1 ? LOW : HIGH);
  }
}

void sendHeartbeat() {
  String response;
  request(API_HEARTBEAT, "POST", "{\"ids\":[1,2,3,4,5]}", response);
}

void checkPzemReset() {
  String response;
  if (!request(API_PZEM_RESET, "GET", "", response)) return;
  StaticJsonDocument<256> doc;
  if (deserializeJson(doc, response)) { Serial.println("[RESET] Respons JSON malformed; state NVS dipertahankan."); return; }
  JsonVariantConst data = doc["data"];
  if (!data.is<JsonObject>()) { Serial.println("[RESET] Field data tidak valid; state NVS dipertahankan."); return; }
  uint64_t eventRequestId = 0;
  if (!parseRequestId(data["reset_request_id"], eventRequestId)) { Serial.println("[RESET] reset_request_id invalid/overflow; state NVS dipertahankan."); return; }
  int resetFlag = data["reset_request"] | -1;
  if (resetFlag != 0 && resetFlag != 1) { Serial.println("[RESET] reset_request invalid; state NVS dipertahankan."); return; }
  if (resetFlag == 0) {
    if (resetRequestId != 0) { resetPrefs.clear(); resetRequestId = 0; resetEventTimestamp = ""; resetAttempts = 0; ackAttempts = 0; resetHardwareDone = false; for (int i = 0; i < 5; i++) resetSensorDone[i] = false; }
    return;
  }
  if (eventRequestId == 0) { Serial.println("[RESET] Request aktif dengan ID 0 ditolak."); return; }
  String eventTimestamp = doc["data"]["updated_at"] | "";
  if (eventRequestId != resetRequestId) {
    resetRequestId = eventRequestId; resetEventTimestamp = eventTimestamp; resetAttempts = 0; ackAttempts = 0; resetCooldownUntil = 0; resetHardwareDone = false; resetFailureReported = false;
    for (int i = 0; i < 5; i++) resetSensorDone[i] = false;
    saveResetState();
  } else if (eventTimestamp != resetEventTimestamp) {
    resetEventTimestamp = eventTimestamp;
    saveResetState();
  }
  if (resetHardwareDone) {
    if (millis() < resetCooldownUntil) return;
    ackAttempts++;
    String ignored;
    String ackBody = String("{\"reset_request\":0,\"request_id\":\"") + String((unsigned long long)resetRequestId) + "\"}";
    if (request(API_PZEM_RESET, "POST", ackBody, ignored)) { resetAttempts = 0; ackAttempts = 0; resetCooldownUntil = 0; saveResetState(); }
    else {
      uint8_t exponent = min((int)ackAttempts, 8);
      unsigned long backoff = 1000UL << exponent;
      if (backoff > ACK_MAX_BACKOFF) backoff = ACK_MAX_BACKOFF;
      resetCooldownUntil = millis() + backoff;
      saveResetState();
      Serial.printf("[RESET] Acknowledgment gagal; retry ke-%u dalam %lu ms, hardware tidak di-reset ulang.\n", ackAttempts, backoff);
    }
    return;
  }
  if (resetAttempts >= RESET_MAX_ATTEMPTS) {
    if (resetFailureReported || millis() < resetCooldownUntil) return;
    uint8_t mask = 0; for (int i = 0; i < 5; i++) if (resetSensorDone[i]) mask |= (1 << i);
    String failureBody = String("{\"reset_request\":0,\"request_id\":\"") + String((unsigned long long)resetRequestId) + "\",\"reset_status\":\"failed\",\"sensor_mask\":" + String(mask) + "}";
    String failureResponse;
    if (request(API_PZEM_RESET, "POST", failureBody, failureResponse)) {
      resetFailureReported = true; saveResetState();
      Serial.println("[RESET] Kegagalan hardware dilaporkan ke backend; sensor berhasil tidak diulang.");
    } else {
      resetCooldownUntil = millis() + RESET_COOLDOWN;
      saveResetState();
      Serial.println("[RESET] Pelaporan kegagalan gagal; akan dicoba kembali tanpa reset hardware.");
    }
    return;
  }
  if (millis() < resetCooldownUntil) return;
  resetAttempts++;
  Serial.println("[RESET] Reset PZEM yang belum berhasil...");
  bool resetOk = true;
  for (int i = 0; i < 5; i++) {
    if (resetSensorDone[i]) continue;
    PZEMConfig& c = pzemCfg[i]; c.ser->end(); delay(150);
    c.ser->begin(9600, SERIAL_8N1, c.rx, c.tx); delay(300);
    PZEM004Tv30 pzem(*c.ser, c.rx, c.tx, c.addr); delay(300);
    bool ok = pzem.resetEnergy(); resetSensorDone[i] = ok; resetOk = resetOk && ok; saveResetState();
    Serial.printf("%s reset: %s\n", c.label, ok ? "OK" : "GAGAL");
  }
  if (resetOk) {
    resetHardwareDone = true;
    resetCooldownUntil = millis();
    saveResetState();
    Serial.println("[RESET] Semua PZEM berhasil; acknowledgment akan dikirim tanpa reset ulang.");
  } else {
    resetCooldownUntil = millis() + RESET_COOLDOWN;
    Serial.printf("[RESET] Gagal, percobaan %u/%u; cooldown aktif.\n", resetAttempts, RESET_MAX_ATTEMPTS);
  }
}

void setup() {
  Serial.begin(115200); delay(500);
  for (int i = 0; i < 5; i++) { pinMode(RELAY_PINS[i], OUTPUT); digitalWrite(RELAY_PINS[i], HIGH); }
  connectWiFi();
  resetPrefs.begin("sems-reset", false);
  loadResetState();
  configTime(7 * 3600, 0, "pool.ntp.org", "time.nist.gov");
  struct tm timeinfo;
  getLocalTime(&timeinfo, 5000);
  sendHeartbeat(); updateRelays(); sendPowerReadings();
}

void loop() {
  connectWiFi();
  unsigned long now = millis();
  if (now - lastRelay >= RELAY_INTERVAL) { lastRelay = now; updateRelays(); }
  if (now - lastHeartbeat >= HEARTBEAT_INTERVAL) { lastHeartbeat = now; sendHeartbeat(); }
  if (now - lastReset >= RESET_INTERVAL) { lastReset = now; checkPzemReset(); }
  if (now - lastPower >= POWER_INTERVAL) { lastPower = now; sendPowerReadings(); }
  delay(20);
}
