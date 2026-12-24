// The head's logic on a PC, with pretend slots. Driven line by line by apps/server/test/head.test.ts.
//   up | down | ws <hex> | touch <x> <y> | tap <uid> | pull <n> | force <n> | push <n> <uid> | kill <n> | wait <ms> | reboot
// Answers: "ws <hex>" for the server, "lights ...", "screen <hash>", and "." when a line is done.
#include <stdio.h>
#include <stdlib.h>

#include <iostream>
#include <map>
#include <memory>
#include <sstream>

#include "../include/core.h"
#include "sha256.h"

static std::vector<uint8_t> unhex(const std::string& s) {
  std::vector<uint8_t> v;
  for (size_t i = 0; i + 1 < s.size(); i += 2) v.push_back(static_cast<uint8_t>(strtol(s.substr(i, 2).c_str(), nullptr, 16)));
  return v;
}

struct Slot {
  std::vector<uint8_t> uid;
  uint8_t mac = 0, no = 0, events = 0, light = 0;
  bool seated = false, dead = false, setup = false, armed = false;
  uint32_t openUntil = 0;
};

struct Pc : head::Hal {
  uint32_t t = 1000;
  std::vector<Slot> slots;
  std::vector<uint8_t> card;
  uint8_t taps = 0;
  std::vector<uint8_t> beeps;
  std::map<uint8_t, std::vector<std::vector<uint8_t>>> flash;
  std::map<std::string, std::vector<uint8_t>> nvs;
  uint16_t px[head::W * head::H] = {};
  int wx = 0, wy = 0, ww = 1, at = 0;

  uint32_t ms() override { return t; }
  Slot* who(uint8_t addr) {
    for (auto& s : slots)
      if (!s.dead && (addr == bus::ADDR_UNASSIGNED ? s.armed : s.no == addr)) return &s;
    return nullptr;
  }
  bool ask(uint8_t addr, uint8_t cmd, const uint8_t* p, size_t n, uint8_t* out, size_t& len) override {
    t += 3;
    len = 0;
    if (addr == bus::ADDR_KIOSK) {
      if (cmd == bus::CMD_STATUS) {
        out[0] = 0, out[1] = taps, out[2] = static_cast<uint8_t>(card.size());
        std::copy(card.begin(), card.end(), out + 3);
        len = 3 + card.size();
      }
      if (cmd == bus::CMD_BEEP && n) beeps.push_back(p[0]);
      return true;
    }
    Slot* s = who(addr);
    if (!s) {
      t += 40;
      return false;
    }
    if (cmd == bus::CMD_STATUS) {
      s->setup = false;
      const bool open = static_cast<int32_t>(s->openUntil - t) > 0;
      out[0] = (s->seated ? bus::F_SEATED : 0) | (open ? bus::F_UNLOCKING : bus::F_LOCKED);
      out[1] = s->events, out[2] = static_cast<uint8_t>(s->uid.size());
      std::copy(s->uid.begin(), s->uid.end(), out + 3);
      len = 3 + s->uid.size();
    } else if (cmd == bus::CMD_UNLOCK) {
      s->openUntil = t + p[0] * 1000u;
    } else if (cmd == bus::CMD_RELOCK) {
      s->openUntil = t;
    } else if (cmd == bus::CMD_LIGHT) {
      s->light = p[0];
    } else if (cmd == bus::CMD_INFO) {
      memset(out, 0, 8);
      out[5] = s->mac;
      len = 8;
    }
    return true;
  }
  void tell(uint8_t, uint8_t cmd, const uint8_t* p, size_t n) override {
    for (auto& s : slots) {
      if (cmd == bus::CMD_SETUP) s.setup = p[0], s.armed = false;
      if (cmd == bus::CMD_ASSIGN && n == 7) {
        if (p[5] == s.mac) s.no = p[6], s.armed = false;
        else if (s.no == p[6]) s.no = 0;
      }
    }
  }
  void ws(const uint8_t* p, size_t n) override {
    printf("ws ");
    for (size_t i = 0; i < n; i++) printf("%02x", p[i]);
    printf("\n");
  }
  void window(int x, int y, int w, int) override { wx = x, wy = y, ww = w, at = 0; }
  void fill(uint16_t c, int n) override {
    for (; n--; at++) px[(wy + at / ww) * head::W + wx + at % ww] = c;
  }
  void store(uint8_t id, bool first, const uint8_t* p, size_t n) override {
    if (first) flash[id].clear();
    flash[id].emplace_back(p, p + n);
  }
  bool recall(uint8_t id, void (*piece)(void*, const uint8_t*, size_t), void* ctx) override {
    if (!flash.count(id)) return false;
    for (auto& m : flash[id]) piece(ctx, m.data(), m.size());
    return true;
  }
  void hmac(const uint8_t* key, size_t n, const char* text, uint8_t out[32]) override { hmacSha256(key, n, text, strlen(text), out); }
  void save(const char* name, const uint8_t* p, size_t n) override { nvs[name].assign(p, p + n); }
  std::vector<uint8_t> load(const char* name) override { return nvs.count(name) ? nvs[name] : std::vector<uint8_t>{}; }
};

int main() {
  Pc pc;
  pc.nvs["mac"] = {1, 2, 3, 4, 5, 6};
  auto core = std::make_unique<head::Core>(pc);
  std::string line, cmd;
  bool begun = false;
  while (std::getline(std::cin, line)) {
    std::istringstream in(line);
    in >> cmd;
    int n = 0, m = 0;
    std::string uid;
    if (cmd == "slot") {  // slot <mac> <number or 0> [uid]
      Slot s;
      in >> n >> m >> uid;
      s.mac = static_cast<uint8_t>(n), s.no = static_cast<uint8_t>(m), s.uid = unhex(uid), s.seated = !uid.empty();
      pc.slots.push_back(s);
    }
    if (cmd == "begin") core->begin(), begun = true;
    if (cmd == "up") core->up();
    if (cmd == "down") core->down();
    if (cmd == "ws") {
      in >> uid;
      const auto v = unhex(uid);
      core->message(v.data(), v.size());
    }
    if (cmd == "touch") in >> n >> m, core->touch(n, m);
    if (cmd == "tap") in >> uid, pc.card = unhex(uid), pc.taps++;
    if (cmd == "pull" || cmd == "force") {
      in >> n;
      Slot& s = pc.slots[n - 1];
      if (cmd == "force" || static_cast<int32_t>(s.openUntil - pc.t) > 0) s.seated = false, s.uid.clear(), s.events++, printf("pulled\n");
    }
    if (cmd == "push") in >> n >> uid, pc.slots[n - 1].seated = true, pc.slots[n - 1].uid = unhex(uid), pc.slots[n - 1].events++;
    if (cmd == "press") in >> n, pc.slots[n - 1].armed = pc.slots[n - 1].setup;
    if (cmd == "kill") in >> n, pc.slots[n - 1].dead = true;
    if (cmd == "skip") in >> n, pc.t += n;
    if (cmd == "wait") {
      in >> n;
      for (const uint32_t end = pc.t + n; static_cast<int32_t>(end - pc.t) > 0; pc.t += 1) core->loop();
    }
    if (cmd == "reboot") core = std::make_unique<head::Core>(pc), core->begin();
    if (cmd == "look") {
      printf("lights");
      for (auto& s : pc.slots) printf(" %u", s.light);
      printf("\nbeeps");
      for (auto b : pc.beeps) printf(" %u", b);
      printf("\nscreen ");
      for (int i = 0; i < head::W * head::H; i++) printf("%04x", pc.px[i]);
      printf("\n");
    }
    (void)begun;
    printf(".\n");
    fflush(stdout);
  }
}
