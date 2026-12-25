// Where the servo's arm stands, and the small correction every servo needs. No Arduino in here, so the tests can run it on a PC.
#pragma once
#include "latch.h"
#include "pins.h"

struct Arm {
  static constexpr int DEGREE_US = 11;
  static constexpr int MOST_US = 11 * DEGREE_US;

  /// A servo's arm only fits on every 17 degrees or so, and the slot needs it within a few. This makes up for the rest.
  int trim = 0;

  int pulse(Latch::Arm place) const {
    return (place == Latch::Arm::Open ? SERVO_OPEN_US : place == Latch::Arm::Bolt ? SERVO_BOLT_US : SERVO_FREE_US) + trim;
  }

  /// What a key does at the desk, over the USB cable: `s` puts the arm straight to the front, in line with the side wall, to fit and
  /// correct it by eye. `+` and `-` turn it by a degree. `f`, `b` and `o` show its three places. Returns the pulse, or 0 for any other key.
  int key(char c) {
    switch (c) {
      case 's': at_ = SERVO_STRAIGHT_US; break;
      case 'f': at_ = SERVO_FREE_US; break;
      case 'b': at_ = SERVO_BOLT_US; break;
      case 'o': at_ = SERVO_OPEN_US; break;
      case '+': set(trim + DEGREE_US); break;
      case '-': set(trim - DEGREE_US); break;
      default: return 0;
    }
    return at_ + trim;
  }

  void set(int us) { trim = us > MOST_US ? MOST_US : us < -MOST_US ? -MOST_US : us; }

 private:
  int at_ = SERVO_STRAIGHT_US;
};
