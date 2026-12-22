// What the hook does, separated from the hardware so the tests can run it on a PC.
//
// The spring closes the hook. The servo can only push it open, so every way this code can
// stop working (crash, reset, power cut) leaves the umbrellas locked and returns working.
#pragma once
#include <stdint.h>

class Latch {
 public:
  static constexpr uint32_t DEBOUNCE_MS = 25;
  static constexpr uint32_t LET_GO_MS = 350;    // after the collar has left, before the hook closes
  static constexpr uint32_t MOVE_MS = 700;      // servo travel plus margin
  static constexpr uint8_t TRIES = 3;
  static constexpr uint8_t MAX_OPEN_S = 60;

  /// Call every few milliseconds with the raw switches.
  void update(uint32_t now, bool rawSeated, bool rawLocked) {
    seated_.update(now, rawSeated);
    locked_.update(now, rawLocked);

    if (open_) {
      if (seated_.on) {
        left_ = false;
      } else if (!left_) {
        left_ = true;
        leftAt_ = now;
      }
      if (static_cast<int32_t>(now - until_) >= 0 || (left_ && now - leftAt_ >= LET_GO_MS)) close(now);
    }

    // Did the hook do as it was told? Pushing again usually frees it.
    const bool obeyed = open_ ? !locked_.on : locked_.on;
    if (obeyed) {
      fault_ = false;
      tries_ = 0;
      movedAt_ = now;
    } else if (now - movedAt_ >= MOVE_MS) {
      movedAt_ = now;
      if (tries_ < TRIES) {
        tries_++;
        nudge_ = true;
      } else {
        fault_ = true;
      }
    }
  }

  void unlock(uint32_t now, uint8_t seconds) {
    if (seconds == 0) seconds = 15;
    if (seconds > MAX_OPEN_S) seconds = MAX_OPEN_S;
    open_ = true;
    left_ = false;
    until_ = now + seconds * 1000u;
    movedAt_ = now;
    tries_ = 0;
  }

  void close(uint32_t now) {
    if (!open_) return;
    open_ = false;
    movedAt_ = now;
    tries_ = 0;
  }

  bool open() const { return open_; }
  bool seated() const { return seated_.on; }
  bool locked() const { return locked_.on; }
  bool fault() const { return fault_; }
  /// True once when the servo should wiggle to free a stuck hook.
  bool takeNudge() {
    const bool n = nudge_;
    nudge_ = false;
    return n;
  }

 private:
  struct Switch {
    bool on = false, last = false;
    uint32_t since = 0;
    void update(uint32_t now, bool raw) {
      if (raw != last) {
        last = raw;
        since = now;
      } else if (raw != on && now - since >= DEBOUNCE_MS) {
        on = raw;
      }
    }
  };
  Switch seated_, locked_;
  bool open_ = false, left_ = false, fault_ = false, nudge_ = false;
  uint32_t until_ = 0, leftAt_ = 0, movedAt_ = 0;
  uint8_t tries_ = 0;
};
