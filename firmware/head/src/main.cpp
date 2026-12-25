// CKasa station head, for the ESP32-2432S028R board. What it decides is in core.h. This file is the
// hardware: screen, touch, slot bus, Wi-Fi, flash.
//
// Two tasks. The network one may wait for a slow server as long as it likes. The main one never waits
// for it, so returns and lights go on whatever the Wi-Fi does.
#include <Arduino.h>
#include <LittleFS.h>
#include <LovyanGFX.hpp>
#include <LGFX_AUTODETECT.hpp>
#include <Preferences.h>
#include <WebSocketsClient.h>
#include <WiFi.h>
#include <esp_mac.h>
#include <esp_task_wdt.h>
#include <mbedtls/md.h>

#include "core.h"
#include "pictures.h"
#include "portal.h"
#include "roots.h"

// Connector CN1 of the board: GND, IO22, IO27, 3.3 V
constexpr int PIN_BUS_RX = 22, PIN_BUS_TX = 27;
constexpr int PIN_BOOT = 0;
constexpr int LEDS[] = {4, 16, 17};

static LGFX lcd;
static Preferences prefs;

// --- messages between the two tasks ---

struct Msg {
  uint16_t len;
  uint8_t data[];
};
static QueueHandle_t fromServer, toServer;
static volatile bool linked = false, networkOff = false;

static bool post(QueueHandle_t q, const uint8_t* p, size_t n, TickType_t wait) {
  Msg* m = static_cast<Msg*>(malloc(sizeof(Msg) + n));
  if (!m) return false;
  m->len = n;
  memcpy(m->data, p, n);
  if (xQueueSend(q, &m, wait) == pdTRUE) return true;
  free(m);
  return false;
}

static void drain(QueueHandle_t q) {
  for (Msg* m; xQueueReceive(q, &m, 0) == pdTRUE;) free(m);
}

// --- what the board can do ---

class Board : public head::Hal {
 public:
  uint32_t ms() override { return millis(); }

  bool ask(uint8_t addr, uint8_t cmd, const uint8_t* p, size_t n, uint8_t* out, size_t& outLen) override {
    // Polling comes round again anyway. An order has to get through.
    for (int tries = cmd == bus::CMD_STATUS ? 1 : 3; tries--;) {
      const uint8_t seq = ++seq_;
      write(addr, seq, cmd, p, n);
      bus::Parser parser;
      bus::Frame f;
      for (const uint32_t t = millis(); millis() - t < 40;) {
        if (!Serial2.available()) {
          delayMicroseconds(200);
          continue;
        }
        bool got = parser.push(static_cast<uint8_t>(Serial2.read()), f);
        for (; got; got = parser.next(f)) {
          if (f.addr != addr || f.seq != seq || f.cmd != (cmd | bus::REPLY)) continue;
          memcpy(out, f.payload, f.len);
          outLen = f.len;
          return true;
        }
      }
    }
    return false;
  }

  void tell(uint8_t addr, uint8_t cmd, const uint8_t* p, size_t n) override {
    write(addr, ++seq_, cmd, p, n);
    delay(3);
  }

  void ws(const uint8_t* p, size_t n) override {
    if (linked) post(toServer, p, n, pdMS_TO_TICKS(50));
  }

  void window(int x, int y, int w, int h) override { lcd.setAddrWindow(x, y, w, h); }
  void fill(uint16_t colour, int n) override { lcd.writeColor(colour, n); }

  void store(uint8_t id, bool first, const uint8_t* p, size_t n) override {
    File f = LittleFS.open(path(id), first ? "w" : "a");
    if (!f) return;
    const uint8_t len[] = {static_cast<uint8_t>(n >> 8), static_cast<uint8_t>(n)};
    f.write(len, 2);
    f.write(p, n);
  }

  bool recall(uint8_t id, void (*piece)(void*, const uint8_t*, size_t), void* ctx) override {
    File f = LittleFS.open(path(id), "r");
    if (!f) {
      // Not met the server yet: the one picture that is built in
      if (id == head::P_CONNECTING || id == head::P_OFFLINE_NO) builtIn(PIC_CONNECTING, sizeof PIC_CONNECTING, piece, ctx);
      return false;
    }
    std::vector<uint8_t> buf(4096);
    uint8_t len[2];
    while (f.read(len, 2) == 2) {
      const size_t n = len[0] << 8 | len[1];
      if (n > buf.size() || f.read(buf.data(), n) != n) return false;
      piece(ctx, buf.data(), n);
    }
    return true;
  }

  static void builtIn(const uint8_t* p, size_t n, void (*piece)(void*, const uint8_t*, size_t), void* ctx) { piece(ctx, p, n); }

  void hmac(const uint8_t* key, size_t n, const char* text, uint8_t out[32]) override {
    mbedtls_md_hmac(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), key, n, reinterpret_cast<const uint8_t*>(text), strlen(text), out);
  }

  void save(const char* name, const uint8_t* p, size_t n) override {
    if (n) prefs.putBytes(name, p, n);
    else prefs.remove(name);
  }

  std::vector<uint8_t> load(const char* name) override {
    if (!strcmp(name, "mac")) {
      std::vector<uint8_t> mac(6);
      esp_efuse_mac_get_default(mac.data());
      return mac;
    }
    std::vector<uint8_t> v(prefs.isKey(name) ? prefs.getBytesLength(name) : 0);
    if (!v.empty()) prefs.getBytes(name, v.data(), v.size());
    return v;
  }

 private:
  void write(uint8_t addr, uint8_t seq, uint8_t cmd, const uint8_t* p, size_t n) {
    while (Serial2.available()) Serial2.read();
    bus::Frame f;
    f.addr = addr;
    f.seq = seq;
    f.cmd = cmd;
    f.len = std::min<size_t>(n, bus::MAX_PAYLOAD);
    if (f.len) memcpy(f.payload, p, f.len);
    uint8_t raw[bus::MAX_FRAME];
    Serial2.write(raw, bus::encode(f, raw));
    Serial2.flush();
  }
  static String path(uint8_t id) { return "/p" + String(id); }
  uint8_t seq_ = 0;
};

static Board board;
static head::Core core(board);
static Settings settings;

// --- network ---

static void join(const Settings& s) {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  // The latency of power saving is what a finger notices most
  WiFi.setSleep(false);
  if (s.user.length()) WiFi.begin(s.ssid.c_str(), WPA2_AUTH_PEAP, s.user.c_str(), s.user.c_str(), s.pass.c_str());
  else WiFi.begin(s.ssid.c_str(), s.pass.c_str());
}

static void networkTask(void*) {
  WebSocketsClient ws;
  const bool tls = settings.url.startsWith("https://");
  String host = settings.url.substring(tls ? 8 : 7);
  const int slash = host.indexOf('/');
  const String path = slash < 0 ? "/head" : host.substring(slash);
  if (slash >= 0) host = host.substring(0, slash);
  uint16_t port = tls ? 443 : 80;
  const int colon = host.indexOf(':');
  if (colon >= 0) {
    port = host.substring(colon + 1).toInt();
    host = host.substring(0, colon);
  }
  ws.onEvent([](WStype_t type, uint8_t* p, size_t n) {
    switch (type) {
      case WStype_CONNECTED:
        drain(toServer);
        linked = true;
        break;
      case WStype_DISCONNECTED:
        linked = false;
        break;
      case WStype_BIN:
        // Full: let the server wait, that is what TCP is for
        while (!post(fromServer, p, n, pdMS_TO_TICKS(2000)) && linked) delay(10);
        break;
      default:
        break;
    }
  });
  const String auth = "Authorization: Bearer " + settings.key;
  ws.setExtraHeaders(auth.c_str());
  ws.setReconnectInterval(2500);
  ws.enableHeartbeat(12000, 6000, 2);
  bool begun = false;
  for (;;) {
    if (networkOff) {
      delay(200);
    } else if (WiFi.status() == WL_CONNECTED) {
      if (!begun) {
        begun = true;
        if (tls) ws.beginSslWithCA(host.c_str(), port, path.c_str(), ROOTS, "ckasa");
        else ws.begin(host, port, path, "ckasa");
      }
      ws.loop();
      for (Msg* m; linked && xQueueReceive(toServer, &m, 0) == pdTRUE; free(m)) ws.sendBIN(m->data, m->len);
    } else {
      linked = false;
    }
    delay(2);
  }
}

// --- first start ---

static void setupMode(const char* problem) {
  networkOff = true;
  esp_task_wdt_delete(nullptr);
  uint16_t cal[8];
  // Ordinary screens differ a little. Four taps on the corners and every button is where it looks.
  lcd.fillScreen(TFT_WHITE);
  lcd.setTextColor(TFT_BLACK);
  lcd.setTextDatum(middle_center);
  lcd.drawString("Touch the arrow tips", 160, 120, &fonts::FreeSansBold12pt7b);
  lcd.calibrateTouch(cal, 0xA1E5, TFT_WHITE, 22);
  prefs.putBytes("touch", cal, sizeof cal);

  uint8_t mac[6];
  esp_efuse_mac_get_default(mac);
  char name[16], pass[9];
  snprintf(name, sizeof name, "CKasa-%02X%02X", mac[4], mac[5]);
  snprintf(pass, sizeof pass, "%08u", static_cast<unsigned>(esp_random() % 100000000));
  lcd.startWrite();
  Board::builtIn(PIC_SETUP, sizeof PIC_SETUP, [](void*, const uint8_t* p, size_t n) { core.picture(p, n); }, nullptr);
  lcd.endWrite();
  lcd.qrcode(String("WIFI:T:WPA;S:") + name + ";P:" + pass + ";;", 14, 60, 132, 3);
  lcd.setTextColor(0x1927, TFT_WHITE);
  lcd.setTextDatum(top_left);
  lcd.drawString(name, 164, 122, &fonts::FreeSansBold12pt7b);
  lcd.drawString(pass, 164, 172, &fonts::FreeSansBold12pt7b);

  Portal().run(name, pass, settings, problem, [] {});
  prefs.putString("ssid", settings.ssid);
  prefs.putString("user", settings.user);
  prefs.putString("pass", settings.pass);
  prefs.putString("url", settings.url);
  prefs.putString("key", settings.key);
  prefs.putBool("proven", false);
  ESP.restart();
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BOOT, INPUT_PULLUP);
  for (const int led : LEDS) {
    pinMode(led, OUTPUT);
    digitalWrite(led, HIGH);
  }
  prefs.begin("ckasa", false);
  LittleFS.begin(true);
  lcd.init();
  // Which way up depends on the board's maker. Landscape, connector side to the left.
  lcd.setRotation(lcd.width() > lcd.height() ? 0 : 1);
  lcd.setBrightness(190);
  uint16_t cal[8];
  if (prefs.getBytesLength("touch") == sizeof cal) {
    prefs.getBytes("touch", cal, sizeof cal);
    lcd.setTouchCalibrate(cal);
  }
  Serial2.setRxBufferSize(512);
  Serial2.begin(115200, SERIAL_8N1, PIN_BUS_RX, PIN_BUS_TX);

  settings.ssid = prefs.getString("ssid");
  settings.user = prefs.getString("user");
  settings.pass = prefs.getString("pass");
  settings.url = prefs.getString("url");
  settings.key = prefs.getString("key");
  Serial.printf("CKasa head %u.%u\n", head::FW_MAJOR, head::FW_MINOR);
  if (!settings.complete()) setupMode("");

  fromServer = xQueueCreate(8, sizeof(Msg*));
  toServer = xQueueCreate(32, sizeof(Msg*));
  join(settings);
  lcd.startWrite();
  core.begin();
  lcd.endWrite();
  xTaskCreatePinnedToCore(networkTask, "net", 10240, nullptr, 1, nullptr, 0);
  esp_task_wdt_init(10, true);
  esp_task_wdt_add(nullptr);
}

void loop() {
  static bool was = false, down = false, proven = prefs.getBool("proven");
  static uint32_t held = 0, touchedAt = 0;
  esp_task_wdt_reset();
  const uint32_t now = millis();

  if (linked != was) {
    was = linked;
    if (was) core.up();
    else {
      drain(fromServer);
      core.down();
    }
  }
  if (!proven && core.online()) prefs.putBool("proven", proven = true);
  // These settings have never worked, so they are probably wrong: ask again
  if (!proven && now > 120000) {
    setupMode(WiFi.status() == WL_CONNECTED ? "連上 Wi-Fi 了，但伺服器沒有回應。請檢查連線碼。The Wi-Fi works, the server did not answer. Check the pairing line."
                                             : "連不上這個 Wi-Fi，請檢查名稱和密碼。Could not join that Wi-Fi. Check name and password.");
  }
  // BOOT held for three seconds: new school Wi-Fi, new station key
  if (digitalRead(PIN_BOOT) == HIGH) held = now;
  else if (now - held > 3000) setupMode("");

  lcd.startWrite();
  for (Msg* m; xQueueReceive(fromServer, &m, 0) == pdTRUE; free(m)) core.message(m->data, m->len);
  core.loop();
  lcd.endWrite();

  if (now - touchedAt > 25) {
    int16_t x, y;
    const bool t = lcd.getTouch(&x, &y);
    // Once per press, however long the finger stays
    if (t && !down) core.touch(constrain(x, 0, head::W - 1), constrain(y, 0, head::H - 1));
    down = t;
    touchedAt = now;
  }
}
