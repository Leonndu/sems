/*
  ============================================================
  EcoWatt ESP32 - Monitoring Listrik
  Backend: Node.js (lokal ATAU hosting)

  ── CARA GANTI MODE ─────────────────────────────────────────
  Cari baris:
    #define MODE  LOCAL_MODE
  Ganti dengan:
    #define MODE  HOSTING_MODE
  Lalu isi SERVER_URL_HOSTING di bawah. Selesai.

  ── CARA GANTI DATA DUMMY → SENSOR ASLI ─────────────────────
  Ubah:
    #define DUMMY_MODE false
  ============================================================
*/

#include <PZEM004Tv30.h>
#include <esp_task_wdt.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>

// ══════════════════════════════════════════════════════════════
//  PILIH MODE: LOCAL_MODE atau HOSTING_MODE
// ══════════════════════════════════════════════════════════════
#define LOCAL_MODE 0
#define HOSTING_MODE 1
#define MODE HOSTING_MODE

// ══════════════════════════════════════════════════════════════
//  KONFIGURASI — UBAH SESUAI KEBUTUHAN
// ══════════════════════════════════════════════════════════════
const char* ssid = "IoTLampu";
const char* password = "12345678";

#define SERVER_URL_LOCAL "http://10.170.64.153:3000"
#define SERVER_URL_HOSTING "https://monitoring-listrik.satupalembang.my.id"

#if MODE == LOCAL_MODE
const char* SERVER_URL = SERVER_URL_LOCAL;
#else
const char* SERVER_URL = SERVER_URL_HOSTING;
#endif

const char* DEVICE_ID = "esp32-demo-01";

// ── FLAG DUMMY ───────────────────────────────────────────────
#define DUMMY_MODE false

// ── Interval baca PZEM saat relay ON (milidetik) ─────────────
#define PZEM_READ_INTERVAL_MS 60000UL  // 60 detik

// ── Delay setelah relay berubah sebelum baca PZEM ───────────
#define RELAY_CHANGE_SETTLE_MS 3000UL  // 3 detik

// ── API Endpoint ─────────────────────────────────────────────
const char* API_POWER = "/api/power-readings";
const char* API_RELAY_ALL = "/api/relay/all";
const char* API_HEARTBEAT = "/api/loads/heartbeat";
const char* API_PZEM_RESET = "/api/pzem/reset";

// ══════════════════════════════════════════════════════════════
//  PIN RELAY — aktif LOW (LOW = ON, HIGH = OFF)
// ══════════════════════════════════════════════════════════════
#define RELAY1_PIN 32
#define RELAY2_PIN 33
#define RELAY3_PIN 27
#define RELAY4_PIN 14
#define RELAY5_PIN 13
const int RELAY_PINS[5] = { RELAY1_PIN, RELAY2_PIN, RELAY3_PIN, RELAY4_PIN, RELAY5_PIN };

// ══════════════════════════════════════════════════════════════
//  KONFIGURASI PZEM
// ══════════════════════════════════════════════════════════════
struct PZEMConfig {
  const char* label;
  int rx, tx;
  uint8_t addr;
  HardwareSerial* ser;
};

PZEMConfig pzemCfg[5] = {
  { "PZEM-1", 16, 17, 0x04, &Serial1 },
  { "PZEM-2", 18, 19, 0x01, &Serial2 },
  { "PZEM-5", 21, 15, 0x03, &Serial1 },
  { "PZEM-3", 25, 26, 0x02, &Serial2 },
  { "PZEM-4", 22, 23, 0x05, &Serial1 },
};

struct PZEMData {
  float voltage, current, power, energy, frequency, pf;
  bool ok;
};

// ── Data dummy kumulatif ──────────────────────────────────────
float dummyEnergy[5] = { 0, 0, 0, 0, 0 };
unsigned long lastDummyTime = 0;

// ── Shared state lintas task ──────────────────────────────────
PZEMData hasilShared[5];
SemaphoreHandle_t hasilMutex;

volatile int relayStatus[5] = { 0, 0, 0, 0, 0 };
volatile bool relayStatusValid[5] = { false, false, false, false, false };
SemaphoreHandle_t relayMutex;

volatile bool dataReadyToSend = false;
volatile bool pzemResetPending = false;

// ── Waktu terakhir relay berubah (untuk settle delay) ────────
volatile unsigned long lastRelayChangeTime = 0;
// ── Flag: ada perubahan relay yang belum di-trigger baca ─────
volatile bool relayChangePending = false;

// ── request_id dari server untuk konfirmasi reset ─────────────
String pendingResetRequestId = "";

// ── State machine scan PZEM ───────────────────────────────────
enum ScanState {
  SCAN_IDLE,
  SCAN_SERIAL_END,
  SCAN_SERIAL_BEGIN,
  SCAN_PZEM_INIT_WAIT,
  SCAN_PZEM_READ,
  SCAN_NEXT,
  SCAN_RESET_WAIT,
  SCAN_RESET_NEXT
};

ScanState scanState = SCAN_IDLE;
int scanIndex = 0;
unsigned long scanTimer = 0;
PZEM004Tv30* pzemPtr = nullptr;
PZEMData hasilLocal[5];
bool sedangReset = false;

// ══════════════════════════════════════════════════════════════
//  HELPER: cek apakah ada relay yang ON
// ══════════════════════════════════════════════════════════════
bool adaRelayOn() {
  bool ada = false;
  if (xSemaphoreTake(relayMutex, pdMS_TO_TICKS(10)) == pdTRUE) {
    for (int i = 0; i < 5; i++) {
      if (relayStatusValid[i] && relayStatus[i] != 0) {
        ada = true;
        break;
      }
    }
    xSemaphoreGive(relayMutex);
  }
  return ada;
}

// ══════════════════════════════════════════════════════════════
//  DATA DUMMY
// ══════════════════════════════════════════════════════════════
void generateDummyReadings(PZEMData out[5]) {
  unsigned long now = millis();
  if (lastDummyTime == 0) lastDummyTime = now;
  float elapsedHours = (float)(now - lastDummyTime) / 3600000.0f;
  lastDummyTime = now;

  Serial.println("[DUMMY] Membuat data sensor palsu...");
  for (int i = 0; i < 5; i++) {
    bool on = false;
    if (xSemaphoreTake(relayMutex, pdMS_TO_TICKS(10)) == pdTRUE) {
      on = relayStatusValid[i] && (relayStatus[i] != 0);
      xSemaphoreGive(relayMutex);
    }

    if (!on) {
      out[i].ok = false;
      Serial.printf("[DUMMY] PZEM-%d dilewati (relay OFF)\n", i + 1);
      continue;
    }

    out[i].voltage = 218.0f + (random(0, 41) / 10.0f);
    out[i].current = 0.08f + i * 0.035f + (random(0, 40) / 1000.0f);
    out[i].pf = 0.92f + (random(0, 7) / 100.0f);
    out[i].frequency = 50.0f;
    out[i].power = out[i].voltage * out[i].current * out[i].pf;
    dummyEnergy[i] += (out[i].power / 1000.0f) * elapsedHours;
    out[i].energy = dummyEnergy[i];
    out[i].ok = true;

    Serial.printf("[DUMMY] PZEM-%d: %.1fV | %.3fA | %.2fW | %.6fkWh | 50.0Hz | pf:%.2f\n",
                  i + 1, out[i].voltage, out[i].current,
                  out[i].power, out[i].energy, out[i].pf);
  }
}

void resetDummyEnergy() {
  Serial.println("[DUMMY] Reset energy kumulatif dummy ke 0...");
  for (int i = 0; i < 5; i++) dummyEnergy[i] = 0;
  lastDummyTime = millis();
}

// ══════════════════════════════════════════════════════════════
//  STATE MACHINE PZEM (sensor asli)
// ══════════════════════════════════════════════════════════════
void mulaiScanPZEM() {
  scanIndex = 0;
  sedangReset = false;
  scanState = SCAN_SERIAL_END;
  Serial.println("\n========== SCAN PZEM SENSOR ==========");
}

void mulaiResetPZEM() {
  scanIndex = 0;
  sedangReset = true;
  scanState = SCAN_SERIAL_END;
  Serial.println("\n========== RESET ENERGY PZEM ==========");
}

void prosesScanPZEM() {
  if (scanState == SCAN_IDLE) return;
  PZEMConfig& cfg = pzemCfg[scanIndex];
  unsigned long now = millis();

  switch (scanState) {

    case SCAN_SERIAL_END:
      cfg.ser->end();
      scanTimer = now;
      scanState = SCAN_SERIAL_BEGIN;
      break;

    case SCAN_SERIAL_BEGIN:
      if (now - scanTimer >= 200) {
        cfg.ser->begin(9600, SERIAL_8N1, cfg.rx, cfg.tx);
        scanTimer = now;
        scanState = SCAN_PZEM_INIT_WAIT;
      }
      break;

    case SCAN_PZEM_INIT_WAIT:
      if (now - scanTimer >= 500) {
        if (pzemPtr) {
          delete pzemPtr;
          pzemPtr = nullptr;
        }
        pzemPtr = new PZEM004Tv30(*cfg.ser, cfg.rx, cfg.tx, cfg.addr);
        scanTimer = now;
        scanState = sedangReset ? SCAN_RESET_WAIT : SCAN_PZEM_READ;
      }
      break;

    case SCAN_PZEM_READ:
      if (now - scanTimer >= 500) {
        bool relayOn = false;
        if (xSemaphoreTake(relayMutex, pdMS_TO_TICKS(10)) == pdTRUE) {
          relayOn = relayStatusValid[scanIndex] && (relayStatus[scanIndex] != 0);
          xSemaphoreGive(relayMutex);
        }

        if (!relayOn) {
          hasilLocal[scanIndex].ok = false;
          Serial.printf("[SENSOR] PZEM-%d dilewati (relay OFF)\n", scanIndex + 1);
        } else {
          PZEMData d;
          d.voltage = pzemPtr->voltage();
          d.current = pzemPtr->current();
          d.power = pzemPtr->power();
          d.energy = pzemPtr->energy();
          d.frequency = pzemPtr->frequency();
          d.pf = pzemPtr->pf();
          d.ok = !isnan(d.voltage);
          hasilLocal[scanIndex] = d;

          Serial.printf("[SENSOR] %s (addr=0x%02X): %s | %.2fV | %.3fA | %.2fW | %.6fkWh | %.2fHz | pf:%.2f\n",
                        cfg.label, cfg.addr,
                        d.ok ? "OK" : "GAGAL",
                        d.ok ? d.voltage : -1,
                        d.ok ? d.current : -1,
                        d.ok ? d.power : -1,
                        d.ok ? d.energy : -1,
                        d.ok ? d.frequency : -1,
                        d.ok ? d.pf : -1);
        }

        scanTimer = now;
        scanState = SCAN_NEXT;
      }
      break;

    case SCAN_NEXT:
      if (now - scanTimer >= 300) {
        scanIndex++;
        if (scanIndex >= 5) {
          scanState = SCAN_IDLE;
          if (xSemaphoreTake(hasilMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
            memcpy(hasilShared, hasilLocal, sizeof(hasilShared));
            xSemaphoreGive(hasilMutex);
            dataReadyToSend = true;
          }
          Serial.println("========== SCAN SENSOR SELESAI ==========\n");
        } else {
          scanState = SCAN_SERIAL_END;
        }
      }
      break;

    case SCAN_RESET_WAIT:
      if (now - scanTimer >= 500) {
        bool ok = pzemPtr->resetEnergy();
        Serial.printf("[RESET] %s (addr=0x%02X) → %s\n",
                      cfg.label, cfg.addr, ok ? "OK" : "GAGAL");
        scanTimer = now;
        scanState = SCAN_RESET_NEXT;
      }
      break;

    case SCAN_RESET_NEXT:
      if (now - scanTimer >= 300) {
        scanIndex++;
        if (scanIndex >= 5) {
          scanState = SCAN_IDLE;
          pzemResetPending = true;
          Serial.println("========== RESET ENERGY SELESAI ==========\n");
        } else {
          scanState = SCAN_SERIAL_END;
        }
      }
      break;

    default: break;
  }
}

// ── Trigger baca / reset ──────────────────────────────────────
void triggerBacaPZEM() {
  if (DUMMY_MODE) {
    Serial.println("\n========== MULAI BACA DUMMY ==========");
    PZEMData dummy[5];
    generateDummyReadings(dummy);
    if (xSemaphoreTake(hasilMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
      memcpy(hasilShared, dummy, sizeof(hasilShared));
      xSemaphoreGive(hasilMutex);
      dataReadyToSend = true;
    }
    Serial.println("========== BACA DUMMY SELESAI ==========\n");
  } else {
    mulaiScanPZEM();
  }
}

void triggerResetPZEM() {
  if (DUMMY_MODE) {
    resetDummyEnergy();
    pzemResetPending = true;
  } else {
    mulaiResetPZEM();
  }
}

// ══════════════════════════════════════════════════════════════
//  HELPER HTTP
// ══════════════════════════════════════════════════════════════
bool httpPost(const char* endpoint, const String& body) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.printf("[HTTP] POST %s GAGAL — WiFi tidak terhubung\n", endpoint);
    return false;
  }

  String url = String(SERVER_URL) + endpoint;
  Serial.printf("[HTTP] POST %s\n", url.c_str());
  Serial.printf("[HTTP] Body: %s\n", body.c_str());

  int code = -1;
  String resp = "";

#if MODE == HOSTING_MODE
  WiFiClientSecure client;
  client.setInsecure();
#else
  WiFiClient client;
#endif

  HTTPClient http;
  if (!http.begin(client, url)) {
    Serial.println("[HTTP] Gagal inisialisasi koneksi");
    return false;
  }
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(8000);
  http.setConnectTimeout(8000);
  code = http.POST(body);
  resp = (code > 0) ? http.getString() : "";
  Serial.printf("[HTTP] → %d | %s\n", code, resp.c_str());
  http.end();
  return code >= 200 && code < 300;
}

bool httpGet(const char* endpoint, String& responseOut) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.printf("[HTTP] GET %s GAGAL — WiFi tidak terhubung\n", endpoint);
    return false;
  }

  String url = String(SERVER_URL) + endpoint;
  Serial.printf("[HTTP] GET %s\n", url.c_str());

  int code = -1;

#if MODE == HOSTING_MODE
  WiFiClientSecure client;
  client.setInsecure();
#else
  WiFiClient client;
#endif

  HTTPClient http;
  if (!http.begin(client, url)) {
    Serial.println("[HTTP] Gagal inisialisasi koneksi");
    return false;
  }
  http.setTimeout(5000);
  http.setConnectTimeout(5000);
  code = http.GET();
  if (code == 200) {
    responseOut = http.getString();
    Serial.printf("[HTTP] → %d | %s\n", code, responseOut.c_str());
    http.end();
    return true;
  }
  Serial.printf("[HTTP] → %d (gagal)\n", code);
  http.end();
  return false;
}

// ── Kirim power readings ──────────────────────────────────────
void kirimData(PZEMData data[5]) {
  Serial.println("[KIRIM] Menyiapkan payload power-readings...");
  StaticJsonDocument<1024> doc;
  doc["device_id"] = DEVICE_ID;
  JsonArray readings = doc.createNestedArray("readings");

  int jumlahOk = 0;
  for (int i = 0; i < 5; i++) {
    if (!data[i].ok) {
      Serial.printf("[KIRIM] PZEM-%d dilewati (data tidak valid / relay OFF)\n", i + 1);
      continue;
    }
    JsonObject r = readings.createNestedObject();
    r["load_id"] = i + 1;
    r["voltage"] = data[i].voltage;
    r["current"] = data[i].current;
    r["power"] = data[i].power;
    r["energy"] = data[i].energy;
    r["frequency"] = data[i].frequency;
    r["power_factor"] = data[i].pf;
    jumlahOk++;
  }

  Serial.printf("[KIRIM] %d dari 5 sensor valid, mengirim...\n", jumlahOk);
  if (jumlahOk == 0) {
    Serial.println("[KIRIM] Tidak ada data valid, batal kirim");
    return;
  }
  String body;
  serializeJson(doc, body);
  bool ok = httpPost(API_POWER, body);
  Serial.printf("[KIRIM] Power readings → %s\n", ok ? "BERHASIL" : "GAGAL");
}

// ── Cek & kontrol relay ───────────────────────────────────────
void cekDanKontrolRelay() {
  String payload;
  if (!httpGet(API_RELAY_ALL, payload)) {
    Serial.println("[RELAY] Gagal ambil status relay");
    return;
  }
  StaticJsonDocument<512> doc;
  if (deserializeJson(doc, payload)) {
    Serial.println("[RELAY] Gagal parse JSON relay");
    return;
  }
  JsonArray data = doc["data"];
  if (xSemaphoreTake(relayMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    for (JsonObject item : data) {
      int id = item["id"];
      int status = item["relay_status"];
      if (id < 1 || id > 5) continue;
      int idx = id - 1;
      bool changed = (!relayStatusValid[idx] || relayStatus[idx] != status);
      relayStatus[idx] = status;
      relayStatusValid[idx] = true;
      if (changed) {
        Serial.printf("[RELAY] Relay %d → %s\n", id, status == 0 ? "OFF" : "ON");
        digitalWrite(RELAY_PINS[idx], status == 1 ? LOW : HIGH);
        lastRelayChangeTime = millis();
        relayChangePending = true;
      }
    }
    xSemaphoreGive(relayMutex);
  }
}

// ── Heartbeat ─────────────────────────────────────────────────
void kirimHeartbeat() {
  Serial.println("[HEARTBEAT] Mengirim heartbeat ke server...");
  bool ok = httpPost(API_HEARTBEAT, "{\"ids\":[1,2,3,4,5]}");
  Serial.printf("[HEARTBEAT] → %s\n", ok ? "BERHASIL" : "GAGAL");
}

// ── Cek flag reset dari backend ───────────────────────────────
void cekResetFlag() {
  if (!DUMMY_MODE && scanState != SCAN_IDLE) {
    Serial.println("[RESET] State machine PZEM sedang berjalan, lewati cek reset");
    return;
  }
  Serial.println("[RESET] Mengecek flag reset dari server...");
  String payload;
  if (!httpGet(API_PZEM_RESET, payload)) {
    Serial.println("[RESET] Gagal ambil flag reset");
    return;
  }
  StaticJsonDocument<256> doc;
  if (deserializeJson(doc, payload)) {
    Serial.println("[RESET] Gagal parse JSON reset");
    return;
  }
  int resetReq = doc["data"]["reset_request"] | 0;
  Serial.printf("[RESET] reset_request = %d\n", resetReq);
  if (resetReq == 1) {
    pendingResetRequestId = doc["data"]["reset_request_id"].as<String>();
    Serial.printf("[RESET] request_id = %s\n", pendingResetRequestId.c_str());
    Serial.println("[RESET] Reset diperintahkan! Memulai proses reset energy...");
    triggerResetPZEM();
  } else {
    Serial.println("[RESET] Tidak ada perintah reset");
  }
}

// ── Konfirmasi reset selesai ──────────────────────────────────
void konfirmasiResetSelesai() {
  Serial.println("[RESET] Mengirim konfirmasi reset selesai...");
  String body = "{\"reset_request\":0,\"request_id\":" + pendingResetRequestId + "}";
  bool ok = httpPost(API_PZEM_RESET, body);
  Serial.printf("[RESET] Konfirmasi → %s\n", ok ? "BERHASIL" : "GAGAL");
  if (ok) pendingResetRequestId = "";
}

// ── Jaga koneksi WiFi ─────────────────────────────────────────
void jagaWiFi() {
  static unsigned long lastWifiCheck = 0;
  if (WiFi.status() == WL_CONNECTED) return;
  unsigned long now = millis();
  if (now - lastWifiCheck < 5000) return;
  lastWifiCheck = now;
  Serial.println("[WIFI] Koneksi terputus! Mencoba reconnect...");
  WiFi.disconnect();
  WiFi.begin(ssid, password);
}

// ══════════════════════════════════════════════════════════════
//  NETWORK TASK (core 0) — relay, heartbeat, reset selalu standby
// ══════════════════════════════════════════════════════════════
void networkTask(void* param) {
  unsigned long lastRelay = 0;
  unsigned long lastHeartbeat = 0;
  unsigned long lastResetCheck = 0;
  unsigned long lastWdtReset = 0;

  Serial.println("[TASK] NetworkTask berjalan di core 0");

  for (;;) {
    unsigned long loopStart = millis();
    jagaWiFi();
    unsigned long now = millis();

    if (now - lastWdtReset >= 1000) {
      lastWdtReset = now;
      esp_task_wdt_reset();
    }

    // relay selalu dicek tiap 500ms
    if (now - lastRelay >= 500) {
      lastRelay = now;
      cekDanKontrolRelay();
    }

    // heartbeat tiap 20 detik
    if (now - lastHeartbeat >= 20000) {
      lastHeartbeat = now;
      vTaskDelay(pdMS_TO_TICKS(100));
      kirimHeartbeat();
    }

    // cek flag reset tiap 10 detik
    if (now - lastResetCheck >= 10000) {
      lastResetCheck = now;
      cekResetFlag();
    }

    if (pzemResetPending) {
      pzemResetPending = false;
      konfirmasiResetSelesai();
    }

    if (dataReadyToSend) {
      dataReadyToSend = false;
      PZEMData snapshot[5];
      if (xSemaphoreTake(hasilMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
        memcpy(snapshot, hasilShared, sizeof(snapshot));
        xSemaphoreGive(hasilMutex);
      }
      kirimData(snapshot);
    }

    unsigned long elapsed = millis() - loopStart;
    vTaskDelay(pdMS_TO_TICKS(elapsed < 100 ? 100 - elapsed : 10));
  }
}

// ══════════════════════════════════════════════════════════════
//  SETUP
// ══════════════════════════════════════════════════════════════
void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println("\n\n========================================");
  Serial.println("  EcoWatt ESP32 - Monitoring Listrik");
  Serial.printf("  Mode jaringan : %s\n", MODE == LOCAL_MODE ? "LOKAL" : "HOSTING");
  Serial.printf("  Server        : %s\n", SERVER_URL);
  Serial.printf("  Data          : %s\n", DUMMY_MODE ? "DUMMY (testing)" : "SENSOR PZEM ASLI");
  Serial.printf("  Device ID     : %s\n", DEVICE_ID);
  Serial.printf("  Interval baca (relay ON) : %lus\n", PZEM_READ_INTERVAL_MS / 1000UL);
  Serial.println("========================================\n");

  esp_task_wdt_init(60, false);
  esp_task_wdt_add(NULL);

  Serial.println("[SETUP] Inisialisasi relay...");
  for (int i = 0; i < 5; i++) {
    pinMode(RELAY_PINS[i], OUTPUT);
    digitalWrite(RELAY_PINS[i], HIGH);  // aktif LOW → HIGH = OFF saat boot
    Serial.printf("[SETUP] Relay %d (PIN %d) → OFF\n", i + 1, RELAY_PINS[i]);
  }

  Serial.printf("[SETUP] Menghubungkan ke WiFi '%s'...\n", ssid);
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  int retry = 0;
  while (WiFi.status() != WL_CONNECTED && retry < 40) {
    delay(250);
    Serial.print(".");
    retry++;
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("[SETUP] WiFi terhubung! IP ESP32: %s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println("[SETUP] Gagal konek WiFi awal — akan retry di background");
  }

  hasilMutex = xSemaphoreCreateMutex();
  relayMutex = xSemaphoreCreateMutex();

  xTaskCreatePinnedToCore(networkTask, "NetworkTask", 8192, NULL, 1, NULL, 0);

  Serial.println("[SETUP] Setup selesai. Loop PZEM berjalan di core 1.");
}

// ══════════════════════════════════════════════════════════════
//  LOOP (core 1) — scan PZEM + trigger berkala
// ══════════════════════════════════════════════════════════════
void loop() {
  static unsigned long lastPzemRead = 0;
  unsigned long now = millis();

  // Jalankan state machine PZEM (non-blocking)
  prosesScanPZEM();

  // Trigger baca berkala saat ada relay ON
  if (scanState == SCAN_IDLE && now - lastPzemRead >= PZEM_READ_INTERVAL_MS) {
    if (adaRelayOn()) {
      lastPzemRead = now;
      triggerBacaPZEM();
    }
  }

  // Trigger baca setelah relay berubah (settle delay)
  if (relayChangePending && scanState == SCAN_IDLE) {
    if (now - lastRelayChangeTime >= RELAY_CHANGE_SETTLE_MS) {
      relayChangePending = false;
      lastPzemRead = now;
      if (adaRelayOn()) {
        Serial.println("[LOOP] Relay berubah → trigger baca PZEM");
        triggerBacaPZEM();
      }
    }
  }

  delay(10);
}
