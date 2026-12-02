/*
  ESP32 Demo Sender - Monitoring Listrik

  Kirim data dummy 5 lampu ke backend Node.js tanpa sensor.
  Saat sensor sudah tersedia, ganti fungsi generateDemoReadings() dengan
  pembacaan sensor Anda. Struktur JSON dan fungsi kirim tidak perlu diubah.

  Library bawaan ESP32 yang digunakan: WiFi, HTTPClient, WiFiClient
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClient.h>

// ==================== WAJIB DIUBAH ====================
const char* WIFI_SSID     = "NAMA_WIFI";
const char* WIFI_PASSWORD = "PASSWORD_WIFI";

// ── Mode LOKAL (development) ────────────────────────────────
// Isi dengan IP laptop/PC yang menjalankan: node server.local.js
// Cari IP laptop: Windows → ipconfig | Linux/Mac → ip a
// Pastikan laptop dan ESP32 terhubung ke WiFi yang SAMA.
// Contoh:
const char* SERVER_URL = "http://192.168.1.10:3000";

// ── Mode HOSTING (production) ───────────────────────────────
// Ganti SERVER_URL di atas dengan URL domain hosting kamu.
// Contoh:
// const char* SERVER_URL = "http://monitoring.namadomainku.com";
// Jika hosting pakai HTTPS, gunakan https:// dan pastikan
// library WiFiClientSecure digunakan (bukan WiFiClient biasa).
// =======================================================

const char* DEVICE_ID = "esp32-demo-01";

const unsigned long SEND_INTERVAL_MS      = 30000; // kirim data tiap 30 detik
const unsigned long HEARTBEAT_INTERVAL_MS = 20000; // heartbeat tiap 20 detik

struct LoadReading {
  uint8_t id;
  float voltage;
  float current;
  float power;
  float energy;
  float frequency;
  float powerFactor;
};

LoadReading loads[5] = {
  {1, 0, 0, 0, 0, 50.0, 0},
  {2, 0, 0, 0, 0, 50.0, 0},
  {3, 0, 0, 0, 0, 50.0, 0},
  {4, 0, 0, 0, 0, 50.0, 0},
  {5, 0, 0, 0, 0, 50.0, 0},
};

unsigned long lastSend      = 0;
unsigned long lastHeartbeat = 0;
unsigned long lastDemoUpdate = 0;

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  Serial.print("Menghubungkan WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.print("WiFi terhubung. IP ESP32: ");
  Serial.println(WiFi.localIP());
}

void ensureWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.println("WiFi putus, menghubungkan kembali...");
  WiFi.disconnect();
  connectWiFi();
}

// ====== DATA DUMMY: ganti isi fungsi ini saat sensor sudah dipasang ======
void generateDemoReadings() {
  unsigned long now = millis();
  if (lastDemoUpdate == 0) lastDemoUpdate = now;

  float elapsedHours = (now - lastDemoUpdate) / 3600000.0;
  lastDemoUpdate = now;

  for (int i = 0; i < 5; i++) {
    loads[i].voltage     = 218.0 + (random(0, 41) / 10.0);
    loads[i].current     = 0.08 + i * 0.035 + (random(0, 40) / 1000.0);
    loads[i].powerFactor = 0.92 + (random(0, 7) / 100.0);
    loads[i].frequency   = 50.0;
    loads[i].power       = loads[i].voltage * loads[i].current * loads[i].powerFactor;
    loads[i].energy     += (loads[i].power / 1000.0) * elapsedHours;
  }
}

String createReadingsJson() {
  String payload = "{\"device_id\":\"" + String(DEVICE_ID) + "\",\"readings\":[";

  for (int i = 0; i < 5; i++) {
    if (i > 0) payload += ",";

    payload += "{\"load_id\":"     + String(loads[i].id);
    payload += ",\"voltage\":"     + String(loads[i].voltage, 1);
    payload += ",\"current\":"     + String(loads[i].current, 3);
    payload += ",\"power\":"       + String(loads[i].power, 1);
    payload += ",\"energy\":"      + String(loads[i].energy, 6);
    payload += ",\"frequency\":"   + String(loads[i].frequency, 1);
    payload += ",\"power_factor\":" + String(loads[i].powerFactor, 2);
    payload += "}";
  }

  payload += "]}";
  return payload;
}

bool httpPost(const String& endpoint, const String& body) {
  WiFiClient client;
  HTTPClient http;
  String url = String(SERVER_URL) + endpoint;

  http.begin(client, url);
  http.addHeader("Content-Type", "application/json");
  int httpCode = http.POST(body);

  Serial.print("POST ");
  Serial.print(endpoint);
  Serial.print(" -> HTTP ");
  Serial.println(httpCode);

  if (httpCode > 0) {
    Serial.println(http.getString());
  } else {
    Serial.println("Gagal kirim. Cek SERVER_URL, WiFi, dan firewall laptop.");
  }

  http.end();
  return httpCode >= 200 && httpCode < 300;
}

void sendReadings() {
  generateDemoReadings();
  String payload = createReadingsJson();
  Serial.println(payload);
  httpPost("/api/power-readings", payload);
}

void sendHeartbeat() {
  // Menandai kelima relay sebagai perangkat yang masih aktif.
  // Heartbeat inilah yang membuat web menampilkan "Terhubung".
  // Jika ESP32 mati dan heartbeat berhenti >60 detik,
  // web otomatis menampilkan "Tidak Terhubung".
  httpPost("/api/loads/heartbeat", "{\"ids\":[1,2,3,4,5]}");
}

void checkResetCommand() {
  WiFiClient client;
  HTTPClient http;
  http.begin(client, String(SERVER_URL) + "/api/pzem/reset");

  int httpCode = http.GET();
  if (httpCode == HTTP_CODE_OK) {
    String response = http.getString();
    if (response.indexOf("\"reset_request\":1") >= 0) {
      for (int i = 0; i < 5; i++) loads[i].energy = 0;
      Serial.println("Reset energi diterima dari dashboard.");
      http.end();
      httpPost("/api/pzem/reset", "{\"reset_request\":0}");
      return;
    }
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(500);
  randomSeed(esp_random());
  connectWiFi();
  sendHeartbeat();
  sendReadings();
}

void loop() {
  ensureWiFi();
  unsigned long now = millis();

  if (now - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
    lastHeartbeat = now;
    sendHeartbeat();
    checkResetCommand();
  }

  if (now - lastSend >= SEND_INTERVAL_MS) {
    lastSend = now;
    sendReadings();
  }
}
