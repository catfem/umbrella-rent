// CKasa node firmware. One source, two builds: an umbrella slot, or the kiosk's card reader.
//
// The bus runs in its own high-priority task, so the master always gets its answer in time,
// whatever the reader or the servo are doing.
#include <Arduino.h>
#include <Preferences.h>
#include <esp_mac.h>
#include <esp_task_wdt.h>

#include "bus_protocol.h"
#include "lights.h"
#include "pins.h"
#if NODE_KIOSK
#include "reader.h"
#else
#include "arm.h"
#include "latch.h"
#endif

constexpr uint8_t FW_MAJOR = 2, FW_MINOR = 1;

// Shared between the bus task and the main loop, always behind `mux`
static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
static struct {
  uint8_t flags = 0, events = 0;
  uint8_t uidLen = 0, uid[10] = {};  // the last card, never anything about an umbrella
  uint8_t light = bus::L_OFF;
  uint32_t heard = 0;     // last time the master spoke to us
  uint8_t unlockFor = 0;  // seconds, for the main loop to pick up
  bool relock = false;
  uint8_t beep = 0;
  bool setup = false;
  uint32_t armedUntil = 0;  // setup: this slot's switch was just pressed
} shared;

static uint8_t address = bus::ADDR_UNASSIGNED;
static uint8_t mac[6];
static Preferences prefs;
static Lights lights;
#if NODE_KIOSK
static Reader reader;
#else
static Latch latch;
static Arm arms;
#endif

struct Lock {
  Lock() { portENTER_CRITICAL(&mux); }
  ~Lock() { portEXIT_CRITICAL(&mux); }
};

#if !NODE_KIOSK
static void saveAddress(uint8_t a) {
  address = a;
  prefs.putUChar("addr", a);
}
#endif

/// Returns true if the frame deserves an answer, written into `out`.
static bool handle(const bus::Frame& in, bus::Frame& out) {
  using namespace bus;
  out.len = 0;
  switch (in.cmd) {
    case CMD_STATUS: {
      Lock l;
      // Being polled means the station is at work, so numbering is over, even if it was cut short
      shared.setup = false;
      out.payload[0] = shared.flags;
      out.payload[1] = shared.events;
      out.payload[2] = shared.uidLen;
      memcpy(out.payload + 3, shared.uid, shared.uidLen);
      out.len = 3 + shared.uidLen;
      return true;
    }
    case CMD_LIGHT: {
      Lock l;
      if (in.len > 0) shared.light = in.payload[0];
      return true;
    }
    case CMD_INFO:
      memcpy(out.payload, mac, 6);
      out.payload[6] = FW_MAJOR;
      out.payload[7] = FW_MINOR;
      out.len = 8;
      return true;
#if NODE_KIOSK
    case CMD_BEEP: {
      Lock l;
      if (in.len > 0) shared.beep = in.payload[0];
      return true;
    }
#else
    case CMD_UNLOCK: {
      Lock l;
      shared.unlockFor = in.len > 0 && in.payload[0] ? in.payload[0] : 15;
      shared.relock = false;
      return true;
    }
    case CMD_RELOCK: {
      Lock l;
      shared.relock = true;
      shared.unlockFor = 0;
      return true;
    }
    case CMD_SETUP: {
      Lock l;
      shared.setup = in.len > 0 && in.payload[0];
      shared.armedUntil = 0;
      return true;
    }
    case CMD_ASSIGN: {
      if (in.len != 7) return false;
      const uint8_t no = in.payload[6];
      if (no == 0 || no >= ADDR_KIOSK) return false;
      const bool mine = memcmp(in.payload, mac, 6) == 0;
      if (mine) saveAddress(no);
      // Two nodes on one number would talk over each other: the newcomer wins
      else if (address == no) saveAddress(ADDR_UNASSIGNED);
      if (mine) {
        Lock l;
        shared.armedUntil = 0;
      }
      return true;
    }
#endif
    default:
      return false;
  }
}

static bool forMe(uint8_t addr) {
  if (addr == bus::ADDR_BROADCAST) return true;
  if (addr != bus::ADDR_UNASSIGNED) return addr == address;
  // "Whoever was just pressed": only during setup, and only that one, or they all shout at once
  Lock l;
  return shared.setup && shared.armedUntil && static_cast<int32_t>(shared.armedUntil - millis()) > 0;
}

static void busTask(void*) {
  esp_task_wdt_add(nullptr);
  bus::Parser parser;
  bus::Frame in, out;
  uint8_t raw[bus::MAX_FRAME];
  uint32_t lastByte = 0;
  const auto serve = [&] {
    if (in.cmd & bus::REPLY || !forMe(in.addr)) return;
    {
      Lock l;
      shared.heard = millis();
    }
    if (!handle(in, out) || in.addr == bus::ADDR_BROADCAST) return;
    out.addr = in.addr;
    out.seq = in.seq;
    out.cmd = in.cmd | bus::REPLY;
    // Give the master's transceiver time to let go of the line
    delayMicroseconds(300);
    Serial1.write(raw, bus::encode(out, raw));
  };
  for (;;) {
    esp_task_wdt_reset();
    while (Serial1.available()) {
      lastByte = millis();
      bool got = parser.push(static_cast<uint8_t>(Serial1.read()), in);
      while (got) {
        serve();
        got = parser.next(in);
      }
    }
    if (parser.pending() && millis() - lastByte > 10 && parser.settle(in)) serve();
    vTaskDelay(1);
  }
}

static bool masterSilent() {
  Lock l;
  return millis() - shared.heard > 5000;
}

#if NODE_KIOSK

static void chirp(uint16_t hz, uint16_t ms) {
  ledcWriteTone(0, hz);
  delay(ms);
  ledcWriteTone(0, 0);
}

static void nodeSetup() {
  address = bus::ADDR_KIOSK;
  ledcSetup(0, 2000, 10);
  ledcAttachPin(PIN_BUZZER, 0);
  reader.begin();
}

static void nodeLoop() {
  static Uid last;
  static uint32_t seenAt = 0;
  Uid now;
  const bool got = reader.read(now);
  if (got) {
    // A card resting on the reader is one tap. Lifted for half a second and back is two.
    if (!(now == last) || millis() - seenAt > 500) {
      Lock l;
      shared.uidLen = now.len;
      memcpy(shared.uid, now.b, now.len);
      shared.events++;
    }
    last = now;
    seenAt = millis();
  }
  uint8_t beep, light;
  {
    Lock l;
    shared.flags = reader.ok() ? 0 : bus::F_READER_FAULT;
    beep = shared.beep;
    shared.beep = 0;
    light = shared.light;
  }
  // The master only sets special lights: at rest the ring invites a tap
  if (masterSilent()) light = bus::L_ERROR;
  else if (got) light = bus::L_READING;
  else if (light == bus::L_OFF) light = bus::L_TAP;
  lights.set(light);
  if (beep == bus::B_TAP) chirp(1800, 60);
  if (beep == bus::B_OK) chirp(1500, 70), chirp(2200, 110);
  if (beep == bus::B_DENY) chirp(420, 220);
  delay(20);
}

#else

// 50 Hz, 14 bits: 20 000 us = 16384
static void servo(int us) { ledcWrite(0, us <= 0 ? 0 : static_cast<uint32_t>(us) * 16384 / 20000); }

/// Setting the arm on the desk: keys typed over the USB cable move it, and it stays put for a minute after the last one.
static bool desk(uint32_t now) {
  static uint32_t until = 0;
  while (Serial.available()) {
    const int was = arms.trim, us = arms.key(static_cast<char>(Serial.read()));
    if (!us) continue;
    if (arms.trim != was) prefs.putShort("trim", static_cast<int16_t>(arms.trim));
    servo(us);
    Serial.printf("arm at %d us, correction %+d degrees\n", us, arms.trim / Arm::DEGREE_US);
    until = (now + 60000) | 1;
  }
  if (until && static_cast<int32_t>(now - until) >= 0) until = 0;
  return until != 0;
}

static void nodeSetup() {
  pinMode(PIN_SEATED, INPUT_PULLUP);
  pinMode(PIN_LOCKED, INPUT_PULLUP);
  ledcSetup(0, 50, 14);
  ledcAttachPin(PIN_SERVO, 0);
  servo(0);
  arms.set(prefs.getShort("trim", 0));
}

static void nodeLoop() {
  static Latch::Arm arm = Latch::Arm::Free;
  static bool wasSeated = false, parked = false;
  static uint32_t servoOffAt = 0;
  const uint32_t now = millis();

  uint8_t unlockFor;
  bool relock, setup;
  {
    Lock l;
    unlockFor = shared.unlockFor;
    relock = shared.relock;
    setup = shared.setup;
    shared.unlockFor = 0;
    shared.relock = false;
  }
  if (unlockFor) latch.unlock(now, unlockFor);
  if (relock) latch.close(now);
  latch.update(now, digitalRead(PIN_SEATED) == LOW, digitalRead(PIN_LOCKED) == LOW);

  // Move, then cut the signal: a servo holding its place hums and gets hot, and its gears hold it well enough. While the slot
  // is open it has to push against the spring. Power may have gone with the arm anywhere, so it always moves once after a start,
  // one slot after the other: sixteen servos starting together would pull the supply down.
  const bool turn = now > 400u + (address ? address * 250u : mac[5] * 16u);
  if (desk(now)) {
    parked = false;  // back to its place afterwards
    servoOffAt = 0;
    latch.takeNudge();
  } else if ((turn && !parked) || ((turn || latch.open()) && latch.arm() != arm)) {
    parked = parked || turn;
    arm = latch.arm();
    servo(arms.pulse(arm));
    servoOffAt = latch.open() ? 0 : (now + Latch::MOVE_MS) | 1;
  }
  if (latch.takeNudge()) {
    servo(latch.open() ? arms.pulse(Latch::Arm::Free) : (arms.pulse(Latch::Arm::Free) + arms.pulse(Latch::Arm::Open)) / 2);
    delay(180);
    servo(arms.pulse(arm = latch.arm()));
    servoOffAt = latch.open() ? 0 : (millis() + Latch::MOVE_MS) | 1;
  }
  if (servoOffAt && static_cast<int32_t>(now - servoOffAt) >= 0) {
    servo(0);
    servoOffAt = 0;
  }

  const bool seated = latch.seated();
  if (seated != wasSeated) {
    wasSeated = seated;
    Lock l;
    shared.events++;
    if (setup && seated) shared.armedUntil = (now + 10000) | 1;
  }

  uint8_t light;
  bool armed;
  {
    Lock l;
    shared.flags = (seated ? bus::F_SEATED : 0) | (latch.locked() ? bus::F_LOCKED : 0) | (latch.fault() ? bus::F_FAULT : 0) |
                   (latch.open() ? bus::F_UNLOCKING : 0);
    light = shared.light;
    armed = shared.armedUntil && static_cast<int32_t>(shared.armedUntil - now) > 0;
  }
  if (setup) light = armed ? bus::L_READING : bus::L_IDENTIFY;
  // No master: returns still work, so keep showing which slots are open
  else if (masterSilent()) light = latch.fault() ? bus::L_ERROR : seated ? bus::L_OFF : bus::L_FREE;
  lights.set(light);
  delay(5);
}

#endif

void setup() {
  Serial.begin(115200);
  esp_efuse_mac_get_default(mac);
  prefs.begin("ckasa", false);
  address = prefs.getUChar("addr", bus::ADDR_UNASSIGNED);
  lights.begin();
  Serial1.setRxBufferSize(512);
  Serial1.begin(115200, SERIAL_8N1, PIN_BUS_RX, PIN_BUS_TX);
  nodeSetup();
  esp_task_wdt_init(5, true);
  esp_task_wdt_add(nullptr);
  xTaskCreate(busTask, "bus", 4096, nullptr, 10, nullptr);
  Serial.printf("CKasa %s node %u.%u, address %u\n", NODE_KIOSK ? "kiosk" : "slot", FW_MAJOR, FW_MINOR, address);
}

void loop() {
  esp_task_wdt_reset();
  nodeLoop();
  lights.draw();
}
