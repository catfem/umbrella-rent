// Everything the head decides for itself. No Arduino in here: apps/server/test/head.test.ts compiles
// this file on a PC and runs it against the real server.
//
// While the server is there, the head is its eyes and hands: it tells what changed in the slots, passes
// on touches and shows the pictures it gets. When the line drops, a student whose card was good a moment
// ago can still take a basic umbrella, and anyone can bring one back: hang it up, tap. The server hears
// about both later.
#pragma once
#include <string.h>

#include <algorithm>
#include <string>
#include <vector>

#include "bus_protocol.h"
#include "protocol.h"

namespace head {

/// What the board can do. main.cpp has the real one, test/host.cpp a pretend one.
struct Hal {
  virtual ~Hal() = default;
  virtual uint32_t ms() = 0;
  /// One question, one answer. Tries again by itself, returns false when nobody answers.
  virtual bool ask(uint8_t addr, uint8_t cmd, const uint8_t* p, size_t n, uint8_t* out, size_t& outLen) = 0;
  virtual void tell(uint8_t addr, uint8_t cmd, const uint8_t* p, size_t n) = 0;
  virtual void ws(const uint8_t* p, size_t n) = 0;
  virtual void window(int x, int y, int w, int h) = 0;
  /// The next `n` pixels of the window are all `colour`
  virtual void fill(uint16_t colour, int n) = 0;
  /// Pictures in flash: written in pieces, `first` starts a new one
  virtual void store(uint8_t id, bool first, const uint8_t* p, size_t n) = 0;
  /// Calls `piece` for every piece written. False if there is no such picture.
  virtual bool recall(uint8_t id, void (*piece)(void*, const uint8_t*, size_t), void* ctx) = 0;
  virtual void hmac(const uint8_t* key, size_t keyLen, const char* text, uint8_t out[32]) = 0;
  /// Small things that survive a power cut
  virtual void save(const char* name, const uint8_t* p, size_t n) = 0;
  virtual std::vector<uint8_t> load(const char* name) = 0;
};

class Core {
 public:
  explicit Core(Hal& hal) : hal_(hal) {}

  void begin() {
    const auto cfg = hal_.load("cfg");
    if (cfg.size() == 2) slots_ = cfg[0], pickup_ = cfg[1];
    const auto pics = hal_.load("pics");
    if (pics.size() == 4) pictures_ = be32(pics.data());
    // How long ago is lost with the power. Counting from now is in the student's favour.
    const auto log = hal_.load("alone");
    for (size_t i = 0; i + DEED_BYTES <= log.size(); i += DEED_BYTES) {
      Deed d;
      d.at = hal_.ms();
      d.slot = log[i];
      d.back = log[i + 1];
      memcpy(d.card, &log[i + 2], 8);
      deeds_.push_back(d);
    }
    downSince_ = hal_.ms();
    show(P_CONNECTING);
  }

  // --- the line to the server ---

  void up() { up_ = true; }

  void down() {
    if (up_) downSince_ = hal_.ms();
    up_ = synced_ = greeted_ = setup_ = false;
  }

  bool online() const { return synced_; }
  bool alone() const { return alone_; }

  void message(const uint8_t* p, size_t n) {
    if (n == 0) return;
    switch (p[0]) {
      case T_DRAW:
        if (n < 3) return;
        if (p[1] == 0) draw(p + 3, n - 3);
        else hal_.store(p[1], p[2] & FIRST, p + 3, n - 3);
        return;
      case T_BUS:
        if (n >= 4) command(p[1], p[2], p[3], p + 4, n - 4);
        return;
      case T_CONFIG:
        if (n < 3) return;
        if (p[1] != slots_ || p[2] != pickup_) hal_.save("cfg", p + 1, 2);
        slots_ = std::min<uint8_t>(p[1], MAX_SLOTS);
        pickup_ = p[2];
        // Now go round once, tell everything, and be live
        next_ = 0;
        round_ = 0;
        fresh_ = true;
        return;
      case T_PASS: {
        if (n < 3) return;
        size_t at = 3;
        if (p[1] & FIRST) {
          if (n < 3u + p[2]) return;
          key_.assign(p + 3, p + 3 + p[2]);
          at += p[2];
          cards_.clear();
          passAt_ = hal_.ms();
        }
        for (; at + 8 <= n; at += 8) cards_.push_back(be64(p + at));
        if (p[1] & LAST) std::sort(cards_.begin(), cards_.end());
        return;
      }
      case T_LENDABLE:
        if (n >= 5) lendable_ = be32(p + 1);
        return;
      case T_ALONE_ACK:
        if (n < 2) return;
        deeds_.erase(deeds_.begin(), deeds_.begin() + std::min<size_t>(p[1], deeds_.size()));
        saveDeeds();
        return;
      case T_PICTURES:
        if (n < 5) return;
        pictures_ = be32(p + 1);
        hal_.save("pics", p + 1, 4);
        return;
    }
  }

  void touch(int x, int y) {
    if (!synced_) return;
    beep(bus::B_TAP);
    const uint8_t m[] = {F_TOUCH, static_cast<uint8_t>(x >> 8), static_cast<uint8_t>(x), static_cast<uint8_t>(y >> 8), static_cast<uint8_t>(y)};
    hal_.ws(m, sizeof m);
  }

  void picture(const uint8_t* p, size_t n) { draw(p, n); }

  /// Ask one node, act on the answer. Call it as often as possible.
  void loop() {
    const uint32_t now = hal_.ms();
    // Let someone who is taking an umbrella or hanging one up finish before handing over to the server
    if (up_ && !greeted_ && !pickup1_.slot && !coming_.until) hello();
    if (!synced_ && !alone_ && !greeted_ && now - downSince_ > (everUp_ ? 4000u : 15000u)) goAlone();
    if (slots_ == 0) return;
    // The card reader comes round more often, so a tap never waits for all the slots
    const uint8_t addr = next_ % 4 == 0 ? static_cast<uint8_t>(bus::ADDR_KIOSK) : slotAt(next_);
    if (!setup_ || addr == bus::ADDR_KIOSK) poll(addr);
    if (++next_ >= roundLength()) {
      next_ = 0;
      if (round_ < 255) round_++;
      if (fresh_ && round_ >= 2) sync();
    }
    if (alone_) aloneTimers(now);
  }

 private:
  static constexpr uint8_t MAX_SLOTS = 30;
  static constexpr size_t DEED_BYTES = 10;
  /// Tapped first: this long to hang it up. Hung up first: the slot asks for a card this long, and takes one for ten minutes.
  static constexpr uint32_t HANG_MS = 45000, CLAIM_MS = 600000, QUEUE_MS = 60000;
  static constexpr uint8_t LOST_AFTER = 5;

  struct Node {
    uint8_t flags = 0, events = 0, len = 0;
    uint8_t uid[10] = {};
    uint8_t misses = 0;
    bool known = false, lost = false, doubt = false;
    /// When the umbrella came or went. 0: before we were switched on.
    uint32_t since = 0;
    /// An umbrella hangs here and the hook has closed on it
    bool held = false;
    /// Hung up while the server wasn't looking, and nobody has tapped for it
    bool unclaimed = false;
    /// What we last told it to show
    uint8_t lit = 0xFF;
  };
  /// What a card did while we were alone
  struct Deed {
    uint32_t at = 0;
    uint8_t slot = 0;
    bool back = false;
    uint8_t card[8] = {};
  };

  static uint64_t be64(const uint8_t* p) { return static_cast<uint64_t>(be32(p)) << 32 | be32(p + 4); }

  // Reader, slot, slot, slot, reader, ...
  int roundLength() const { return slots_ + (slots_ + 2) / 3; }
  uint8_t slotAt(int i) const { return static_cast<uint8_t>(i - i / 4); }
  Node& node(uint8_t addr) { return addr == bus::ADDR_KIOSK ? reader_ : slot_[addr]; }

  // --- the slots ---

  void poll(uint8_t addr) {
    Node& n = node(addr);
    uint8_t p[bus::MAX_PAYLOAD];
    size_t len = 0;
    if (!hal_.ask(addr, bus::CMD_STATUS, nullptr, 0, p, len) || len < 3 || len < 3u + p[2] || p[2] > 10) {
      if (n.misses < 255) n.misses++;
      if (n.misses == LOST_AFTER || (!n.known && n.misses == 1)) {
        n.lost = true;
        if (synced_) report(addr);
      }
      return;
    }
    n.misses = 0;
    const bool same = n.known && !n.lost && p[0] == n.flags && p[1] == n.events && p[2] == n.len && memcmp(p + 3, n.uid, n.len) == 0;
    if (same) {
      n.doubt = false;
      return;
    }
    const bool leaves = n.known && !n.lost && addr != bus::ADDR_KIOSK && (n.flags & bus::F_SEATED) && !(p[0] & bus::F_SEATED);
    // A bumped umbrella bounces the switch. Really gone means gone twice in a row.
    if (leaves && !n.doubt) {
      n.doubt = true;
      return;
    }
    n.doubt = false;
    const bool known = n.known;
    const uint8_t events = n.events;
    if (known && (p[0] ^ n.flags) & bus::F_SEATED) n.since = stamp();
    n.flags = p[0];
    n.events = p[1];
    n.len = p[2];
    memcpy(n.uid, p + 3, n.len);
    n.known = true;
    n.lost = false;
    if (synced_) report(addr);
    if (addr == bus::ADDR_KIOSK) {
      if (alone_ && known && events != n.events && n.len) tapped(n);
      return;
    }
    const bool seated = n.flags & bus::F_SEATED;
    // What hangs there when we wake up is nothing that just happened
    if (!known) n.held = seated;
    else if (n.held && !seated) left(addr, n);
    else if (!n.held && seated && n.flags & bus::F_LOCKED) arrived(addr, n);
  }

  uint32_t stamp() const { return std::max<uint32_t>(1, hal_.ms()); }

  void report(uint8_t addr) {
    const Node& n = node(addr);
    if (n.lost || !n.known) {
      const uint8_t m[] = {F_LOST, addr};
      return hal_.ws(m, sizeof m);
    }
    uint8_t m[6 + 13] = {F_STATUS, addr};
    put32(m + 2, n.since ? hal_.ms() - n.since : UNKNOWN_AGE);
    m[6] = n.flags;
    m[7] = n.events;
    m[8] = n.len;
    memcpy(m + 9, n.uid, n.len);
    hal_.ws(m, 9u + n.len);
  }

  void hello() {
    greeted_ = everUp_ = true;
    uint8_t m[14] = {F_HELLO, PROTO, FW_MAJOR, FW_MINOR};
    const auto mac = hal_.load("mac");
    if (mac.size() == 6) memcpy(m + 4, mac.data(), 6);
    put32(m + 10, pictures_);
    hal_.ws(m, sizeof m);
  }

  void sync() {
    fresh_ = false;
    alone_ = false;
    for (const Deed& d : deeds_) {
      uint8_t m[15] = {F_ALONE};
      put32(m + 1, hal_.ms() - d.at);
      m[5] = d.slot;
      m[6] = d.back;
      memcpy(m + 7, d.card, 8);
      hal_.ws(m, sizeof m);
    }
    synced_ = true;
    for (uint8_t i = 1; i <= slots_; i++) {
      // From here on the server asks whose it is
      slot_[i].unclaimed = false;
      report(i);
    }
    report(bus::ADDR_KIOSK);
    const uint8_t done = F_SYNCED;
    hal_.ws(&done, 1);
  }

  void command(uint8_t id, uint8_t addr, uint8_t cmd, const uint8_t* p, size_t n) {
    // A slot that is polled takes it as "numbering is over", so leave them alone while it lasts
    if (cmd == bus::CMD_SETUP && n) setup_ = p[0];
    if (addr == bus::ADDR_BROADCAST || id == 0) return hal_.tell(addr, cmd, p, n);
    uint8_t m[3 + bus::MAX_PAYLOAD] = {F_BUS_REPLY, id};
    size_t len = 0;
    m[2] = hal_.ask(addr, cmd, p, n, m + 3, len);
    hal_.ws(m, 3 + (m[2] ? len : 0));
  }

  // --- on our own ---

  void goAlone() {
    alone_ = true;
    for (Node& n : slot_) n.lit = 0xFF;
    // Hung up in the moment the line went: they are still standing there
    if (waiting()) note(P_CLAIM, HANG_MS);
    else rest();
    lights();
  }

  /// Is there anything left we could lend?
  uint8_t spare() const {
    if (cards_.empty() || hal_.ms() - passAt_ > 24u * 3600 * 1000) return 0;
    for (uint8_t i = 1; i <= slots_; i++)
      if (lendable_ >> (i - 1) & 1 && slot_[i].held && !slot_[i].lost && !(slot_[i].flags & bus::F_FAULT)) return i;
    return 0;
  }

  void rest() {
    noteUntil_ = 0;
    show(spare() ? P_OFFLINE : P_OFFLINE_NO);
  }

  void note(uint8_t picture, uint32_t ms) {
    show(picture);
    noteUntil_ = std::max<uint32_t>(1, hal_.ms() + ms);
  }

  static bool past(uint32_t now, uint32_t when) { return static_cast<int32_t>(now - when) >= 0; }

  bool roomFor() const {
    for (uint8_t i = 1; i <= slots_; i++)
      if (empty(i)) return true;
    return false;
  }
  bool empty(uint8_t i) const { return !slot_[i].held && !slot_[i].lost && !(slot_[i].flags & (bus::F_SEATED | bus::F_FAULT)); }

  /// Hung up a moment ago and nobody has tapped for it. In a queue the first to hang is the first to tap,
  /// further back someone probably walked off, and the last one is the likelier match.
  uint8_t waiting() const {
    const uint32_t now = hal_.ms();
    uint8_t best = 0;
    for (uint8_t i = 1; i <= slots_; i++) {
      if (!slot_[i].unclaimed || now - slot_[i].since > CLAIM_MS) continue;
      if (!best) {
        best = i;
        continue;
      }
      const uint32_t a = now - slot_[i].since, b = now - slot_[best].since;
      const bool fresh = a <= QUEUE_MS, was = b <= QUEUE_MS;
      if (fresh != was ? fresh : fresh ? a > b : a < b) best = i;
    }
    return best;
  }

  void tapped(const Node& n) {
    if (pickup1_.slot) return beep(bus::B_DENY);
    // A phone makes up a new number, starting with 08, for every tap
    if (n.len == 4 && n.uid[0] == 0x08) return beep(bus::B_DENY), note(P_OFFLINE_PHONE, 4000);
    char text[21];
    for (int i = 0; i < n.len; i++) sprintf(text + 2 * i, "%02X", n.uid[i]);
    uint8_t mac[32];
    hal_.hmac(key_.data(), key_.size(), text, mac);
    if (!std::binary_search(cards_.begin(), cards_.end(), be64(mac))) return bring(mac);
    const uint8_t slot = spare();
    if (!slot || !order(slot, bus::CMD_UNLOCK, pickup_)) return beep(bus::B_DENY), note(P_OFFLINE_NO, 5000);
    pickup1_.slot = slot;
    pickup1_.until = hal_.ms() + pickup_ * 1000u;
    memcpy(pickup1_.card, mac, 8);
    beep(bus::B_OK);
    noteUntil_ = 0;
    show(P_TAKE + slot);
    lights();
  }

  /// Not on the list of those who may borrow, so they have one out. Or they are nobody, which the server will find out.
  void bring(const uint8_t* card) {
    if (const uint8_t slot = waiting()) return back(slot, card);
    if (!roomFor()) return beep(bus::B_DENY), note(P_OFFLINE_NO, 5000);
    coming_.until = std::max<uint32_t>(1, hal_.ms() + HANG_MS);
    memcpy(coming_.card, card, 8);
    beep(bus::B_OK);
    note(P_HANG, HANG_MS);
    lights();
  }

  void back(uint8_t slot, const uint8_t* card) {
    record(slot, true, slot_[slot].since, card);
    slot_[slot].unclaimed = false;
    thanks_ |= 1u << (slot - 1);
    thanksUntil_ = hal_.ms() + 4000;
    beep(bus::B_OK);
    note(P_RETURNED, 6000);
    lights();
  }

  void arrived(uint8_t slot, Node& n) {
    n.held = true;
    // Whatever hangs there now, the server never said we may lend it
    lendable_ &= ~(1u << (slot - 1));
    if (synced_) return;
    if (alone_ && coming_.until) {
      coming_.until = 0;
      return back(slot, coming_.card);
    }
    n.unclaimed = true;
    if (!alone_) return;
    beep(bus::B_TAP);
    if (!pickup1_.slot) note(P_CLAIM, HANG_MS);
    lights();
  }

  void left(uint8_t slot, Node& n) {
    n.held = n.unclaimed = false;
    lendable_ &= ~(1u << (slot - 1));
    if (!alone_) return;
    if (pickup1_.slot == slot) {
      record(slot, false, hal_.ms(), pickup1_.card);
      cards_.erase(std::remove(cards_.begin(), cards_.end(), be64(pickup1_.card)), cards_.end());
      pickup1_.slot = 0;
      order(slot, bus::CMD_RELOCK, 0);
      beep(bus::B_OK);
      note(P_TAKEN, 6000);
    }
    lights();
  }

  void aloneTimers(uint32_t now) {
    if (pickup1_.slot && past(now, pickup1_.until)) {
      order(pickup1_.slot, bus::CMD_RELOCK, 0);
      pickup1_.slot = 0;
      rest();
      lights();
    }
    if (coming_.until && past(now, coming_.until)) coming_.until = 0, lights();
    if (noteUntil_ && past(now, noteUntil_)) rest(), lights();
    if (thanks_ && past(now, thanksUntil_)) thanks_ = 0, lights();
  }

  /// Every slot shows what it is there for. Only what changes goes over the wire.
  void lights() {
    const uint32_t now = hal_.ms();
    for (uint8_t i = 1; i <= slots_; i++) {
      Node& n = slot_[i];
      const uint8_t l = pickup1_.slot == i               ? bus::L_TAKE
                        : thanks_ >> (i - 1) & 1         ? bus::L_THANKS
                        : n.flags & bus::F_FAULT         ? bus::L_ERROR
                        : n.held                         ? (n.unclaimed && now - n.since < HANG_MS ? bus::L_TAP : bus::L_READY)
                        : coming_.until && empty(i)      ? bus::L_HANG
                                                         : bus::L_FREE;
      if (l == n.lit || n.lost) continue;
      if (order(i, bus::CMD_LIGHT, l)) n.lit = l;
    }
  }

  bool order(uint8_t addr, uint8_t cmd, uint8_t arg) {
    uint8_t out[bus::MAX_PAYLOAD];
    size_t len = 0;
    return hal_.ask(addr, cmd, &arg, 1, out, len);
  }
  void beep(uint8_t b) { order(bus::ADDR_KIOSK, bus::CMD_BEEP, b); }

  void record(uint8_t slot, bool back, uint32_t at, const uint8_t* card) {
    Deed d;
    d.at = at;
    d.slot = slot;
    d.back = back;
    memcpy(d.card, card, 8);
    deeds_.push_back(d);
    saveDeeds();
  }

  void saveDeeds() {
    std::vector<uint8_t> v(deeds_.size() * DEED_BYTES);
    for (size_t i = 0; i < deeds_.size(); i++) {
      uint8_t* p = &v[i * DEED_BYTES];
      p[0] = deeds_[i].slot;
      p[1] = deeds_[i].back;
      memcpy(p + 2, deeds_[i].card, 8);
    }
    hal_.save("alone", v.data(), v.size());
  }

  // --- pictures ---

  void show(uint8_t id) {
    hal_.recall(id, [](void* self, const uint8_t* p, size_t n) { static_cast<Core*>(self)->draw(p, n); }, this);
  }

  /// Rectangles, see packPixels() in head-protocol.ts. Anything that doesn't add up is dropped.
  void draw(const uint8_t* p, size_t n) {
    const uint8_t* end = p + n;
    while (end - p >= 8) {
      const int x = be16(p), y = p[2], w = be16(p + 3), h = p[5];
      const int len = be16(p + 6);
      p += 8;
      if (len > end - p || w == 0 || h == 0 || x + w > W || y + h > H) return;
      const uint8_t* stop = p + len;
      int left = w * h;
      hal_.window(x, y, w, h);
      while (p < stop && left > 0) {
        const int c = *p++;
        const int k = c < 128 ? c + 1 : c - 127;
        const int bytes = c < 128 ? 2 : 2 * k;
        if (stop - p < bytes || k > left) return;
        if (c < 128) hal_.fill(be16(p), k);
        else
          for (int i = 0; i < k; i++) hal_.fill(be16(p + 2 * i), 1);
        p += bytes;
        left -= k;
      }
      p = stop;
    }
  }

  Hal& hal_;
  Node slot_[MAX_SLOTS + 1], reader_;
  uint8_t slots_ = 0, pickup_ = 15;
  uint32_t pictures_ = 0;
  bool up_ = false, greeted_ = false, synced_ = false, alone_ = false, everUp_ = false, fresh_ = false, setup_ = false;
  uint32_t downSince_ = 0;
  int next_ = 0;
  uint8_t round_ = 0;

  std::vector<uint8_t> key_;
  std::vector<uint64_t> cards_;
  uint32_t passAt_ = 0, lendable_ = 0;
  std::vector<Deed> deeds_;
  struct {
    uint8_t slot = 0;
    uint32_t until = 0;
    uint8_t card[8] = {};
  } pickup1_;
  /// Someone tapped who can only be here to bring one back. The next one hung up is theirs.
  struct {
    uint32_t until = 0;
    uint8_t card[8] = {};
  } coming_;
  uint32_t noteUntil_ = 0, thanks_ = 0, thanksUntil_ = 0;
};

}  // namespace head
