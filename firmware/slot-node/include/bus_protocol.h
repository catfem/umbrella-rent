// RS-485 frame codec, the twin of packages/core/src/bus.ts. No Arduino in here, so the
// same file is compiled on a PC and checked against the TypeScript one by the tests.
//
//   A5  addr  seq  cmd  len  payload[len]  crcHi crcLo
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <string.h>

namespace bus {

constexpr uint8_t SOF = 0xA5;
constexpr uint8_t MAX_PAYLOAD = 64;
constexpr uint8_t MAX_FRAME = MAX_PAYLOAD + 7;
constexpr uint8_t ADDR_UNASSIGNED = 0;
constexpr uint8_t ADDR_KIOSK = 31;
constexpr uint8_t ADDR_BROADCAST = 255;
constexpr uint8_t REPLY = 0x80;

enum Cmd : uint8_t {
  CMD_STATUS = 0x01,
  CMD_UNLOCK = 0x02,
  CMD_LIGHT = 0x03,
  CMD_SETUP = 0x04,
  CMD_ASSIGN = 0x05,
  CMD_BEACONS = 0x06,
  CMD_BEEP = 0x07,
  CMD_INFO = 0x08,
  CMD_RELOCK = 0x09,
  CMD_WATCH = 0x0A,
};

enum Light : uint8_t { L_OFF, L_READY, L_TAKE, L_READING, L_THANKS, L_ERROR, L_IDENTIFY, L_FREE, L_TAP };
enum Beep : uint8_t { B_TAP = 1, B_OK = 2, B_DENY = 3 };
enum Flag : uint8_t { F_SEATED = 0x01, F_LOCKED = 0x02, F_FAULT = 0x04, F_UNLOCKING = 0x08, F_READER_FAULT = 0x10 };

inline uint16_t crc16(const uint8_t* d, size_t n) {
  uint16_t crc = 0xFFFF;
  while (n--) {
    crc ^= static_cast<uint16_t>(*d++) << 8;
    for (int b = 0; b < 8; b++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
  }
  return crc;
}

struct Frame {
  uint8_t addr = 0, seq = 0, cmd = 0, len = 0;
  uint8_t payload[MAX_PAYLOAD] = {};
};

/// Returns the number of bytes written. `out` must hold MAX_FRAME.
inline size_t encode(const Frame& f, uint8_t* out) {
  const uint8_t len = f.len > MAX_PAYLOAD ? MAX_PAYLOAD : f.len;
  out[0] = SOF;
  out[1] = f.addr;
  out[2] = f.seq;
  out[3] = f.cmd;
  out[4] = len;
  memcpy(out + 5, f.payload, len);
  const uint16_t crc = crc16(out + 1, 4u + len);
  out[5 + len] = crc >> 8;
  out[6 + len] = crc & 0xFF;
  return 7u + len;
}

/// Feed it one byte at a time. Resynchronises after noise and drops frames with a bad CRC.
class Parser {
 public:
  /// Returns true when `out` holds a complete frame. Call next() until it returns false.
  bool push(uint8_t b, Frame& out) {
    if (n_ == sizeof buf_) drop(1);
    buf_[n_++] = b;
    return next(out);
  }

  bool next(Frame& out) {
    for (;;) {
      size_t start = 0;
      while (start < n_ && buf_[start] != SOF) start++;
      drop(start);
      if (n_ < 7) return false;
      const uint8_t len = buf_[4];
      if (len > MAX_PAYLOAD) {
        drop(1);
        continue;
      }
      const size_t total = 7u + len;
      if (n_ < total) return false;
      const uint16_t crc = static_cast<uint16_t>(buf_[total - 2] << 8 | buf_[total - 1]);
      if (crc16(buf_ + 1, total - 3) != crc) {
        drop(1);
        continue;
      }
      out.addr = buf_[1];
      out.seq = buf_[2];
      out.cmd = buf_[3];
      out.len = len;
      memcpy(out.payload, buf_ + 5, len);
      drop(total);
      return true;
    }
  }

  /// The line went quiet with half a frame waiting: that was noise. Look behind it.
  bool settle(Frame& out) {
    while (n_ > 0) {
      drop(1);
      if (next(out)) return true;
    }
    return false;
  }

  bool pending() const { return n_ > 0; }

 private:
  void drop(size_t k) {
    if (k == 0) return;
    n_ -= k;
    memmove(buf_, buf_ + k, n_);
  }
  uint8_t buf_[MAX_FRAME * 2];
  size_t n_ = 0;
};

}  // namespace bus
