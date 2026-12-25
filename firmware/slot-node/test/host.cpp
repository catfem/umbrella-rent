// Runs on a PC. Driven by packages/core/test/bus.test.ts, which compiles it with g++.
//   host encode <addr> <seq> <cmd> <hex>   prints the frame
//   host parse <hex>                       prints every frame found, one per line
//   host latch                             checks the hook logic, prints "ok"
#include <stdio.h>
#include <stdlib.h>
#include <string>
#include <vector>

#include "../include/arm.h"
#include "../include/bus_protocol.h"
#include "../include/latch.h"

static std::vector<uint8_t> unhex(const char* s) {
  std::vector<uint8_t> v;
  for (; s[0] && s[1]; s += 2) v.push_back(static_cast<uint8_t>(strtol(std::string(s, 2).c_str(), nullptr, 16)));
  return v;
}

static void show(const bus::Frame& f) {
  printf("%u %u %u ", f.addr, f.seq, f.cmd);
  for (int i = 0; i < f.len; i++) printf("%02x", f.payload[i]);
  printf("\n");
}

#define CHECK(x) \
  if (!(x)) { printf("line %d: %s\n", __LINE__, #x); return 1; }

struct Rig {
  Latch l;
  uint32_t t = 0;
  bool seated = true, locked = true, stuck = false;
  int nudges = 0;
  // A perfect hook follows the servo, a stuck one stays where it is
  void run(uint32_t ms) {
    for (uint32_t end = t + ms; t < end; t += 5) {
      if (!stuck) locked = !l.open();
      l.update(t, seated, locked);
      if (l.takeNudge()) nudges++;
    }
  }
};

static int latchTests() {
  {
    Rig r;
    r.run(100);
    CHECK(r.l.seated() && r.l.locked() && !r.l.open() && !r.l.fault());
    r.l.unlock(r.t, 15);
    r.run(500);
    CHECK(r.l.open() && !r.l.locked());
    r.seated = false;  // pulled out: closes by itself, soon but not on their fingers
    r.run(200);
    CHECK(r.l.open());
    r.run(400);
    CHECK(!r.l.open() && r.l.locked() && !r.l.seated() && !r.l.fault());
  }
  {
    using Arm = Latch::Arm;
    Rig r;  // bolted while an umbrella hangs there, free as soon as the slot is empty
    r.run(200);
    CHECK(r.l.arm() == Arm::Free);
    r.run(400);
    CHECK(r.l.arm() == Arm::Bolt);
    r.seated = false;  // a good shake
    r.run(300);
    r.seated = true;
    r.run(300);
    CHECK(r.l.arm() == Arm::Bolt);
    r.l.unlock(r.t, 15);
    r.run(100);
    CHECK(r.l.arm() == Arm::Open);
    r.seated = false;
    r.run(500);
    CHECK(r.l.arm() == Arm::Free);
    r.run(5000);
    CHECK(r.l.arm() == Arm::Free && !r.l.fault());
    r.seated = true;  // the next one comes in
    r.run(600);
    CHECK(r.l.arm() == Arm::Bolt);
    r.seated = false;  // torn out
    r.run(1200);
    CHECK(r.l.arm() == Arm::Free);
  }
  {
    Rig r;  // nobody pulls
    r.l.unlock(r.t, 3);
    r.run(2900);
    CHECK(r.l.open());
    r.run(200);
    CHECK(!r.l.open());
  }
  {
    Rig r;  // a silly time from the bus can't leave it open all day
    r.l.unlock(r.t, 255);
    r.run(61000);
    CHECK(!r.l.open());
  }
  {
    Rig r;  // stuck: tries a few times, then says so, then recovers
    r.run(100);
    r.stuck = true;
    r.l.unlock(r.t, 15);
    r.run(2000);
    CHECK(!r.l.fault() && r.nudges >= 2);
    r.run(1500);
    CHECK(r.l.fault() && r.nudges == Latch::TRIES);
    r.stuck = false;
    r.run(200);
    CHECK(!r.l.fault());
  }
  {
    Rig r;  // contact bounce shorter than the filter is invisible
    r.run(100);
    r.seated = false;
    r.run(15);
    r.seated = true;
    r.run(100);
    CHECK(r.l.seated());
  }
  {
    Rig r;  // the millisecond counter wraps every 49 days
    r.t = 0xFFFFFFFFu - 1000;
    r.l.update(r.t, true, true);
    r.t += 30;
    r.l.update(r.t, true, true);
    r.l.unlock(r.t, 3);
    for (int i = 0; i < 560; i++, r.t += 5) r.l.update(r.t, true, false);
    CHECK(r.l.open());
    for (int i = 0; i < 80; i++, r.t += 5) r.l.update(r.t, true, false);
    CHECK(!r.l.open());
  }
  {
    Arm a;  // the correction moves every place alike, a degree at a time, and stops before it could reach the next tooth
    CHECK(a.pulse(Latch::Arm::Free) == SERVO_FREE_US);
    CHECK(a.key('x') == 0 && a.key('\n') == 0);
    CHECK(a.key('s') == SERVO_STRAIGHT_US);
    CHECK(a.key('-') == SERVO_STRAIGHT_US - 11);
    CHECK(a.key('-') == SERVO_STRAIGHT_US - 22);
    CHECK(a.key('b') == SERVO_BOLT_US - 22 && a.pulse(Latch::Arm::Bolt) == SERVO_BOLT_US - 22);
    CHECK(a.key('+') == SERVO_BOLT_US - 11);
    CHECK(a.pulse(Latch::Arm::Open) == SERVO_OPEN_US - 11);
    for (int i = 0; i < 40; i++) a.key('+');
    CHECK(a.trim == Arm::MOST_US);
    a.set(-5000);
    CHECK(a.trim == -Arm::MOST_US);
  }
  printf("ok\n");
  return 0;
}

int main(int argc, char** argv) {
  const std::string mode = argc > 1 ? argv[1] : "";
  if (mode == "latch") return latchTests();
  if (mode == "encode" && argc == 6) {
    bus::Frame f;
    f.addr = atoi(argv[2]);
    f.seq = atoi(argv[3]);
    f.cmd = atoi(argv[4]);
    const auto p = unhex(argv[5]);
    f.len = p.size();
    if (!p.empty()) memcpy(f.payload, p.data(), p.size());
    uint8_t out[bus::MAX_FRAME];
    const size_t n = bus::encode(f, out);
    for (size_t i = 0; i < n; i++) printf("%02x", out[i]);
    printf("\n");
    return 0;
  }
  if (mode == "parse" && argc == 3) {
    bus::Parser p;
    bus::Frame f;
    for (uint8_t b : unhex(argv[2])) {
      bool got = p.push(b, f);
      while (got) {
        show(f);
        got = p.next(f);
      }
    }
    while (p.settle(f)) show(f);
    return 0;
  }
  return 2;
}
