// Head <-> server messages, the twin of packages/core/src/head-protocol.ts (documented there).
#pragma once
#include <stdint.h>

namespace head {

constexpr int W = 320, H = 240;
constexpr uint8_t PROTO = 2;
constexpr uint8_t FW_MAJOR = 2, FW_MINOR = 0;
constexpr uint32_t UNKNOWN_AGE = 0xFFFFFFFF;

enum ToHead : uint8_t { T_DRAW = 0x01, T_BUS = 0x02, T_CONFIG = 0x03, T_PASS = 0x04, T_LENDABLE = 0x05, T_ALONE_ACK = 0x06, T_PICTURES = 0x07 };
enum FromHead : uint8_t { F_TOUCH = 0x81, F_BUS_REPLY = 0x82, F_STATUS = 0x83, F_LOST = 0x84, F_HELLO = 0x85, F_ALONE = 0x86, F_SYNCED = 0x87 };
enum Stored : uint8_t { P_OFFLINE = 1, P_OFFLINE_NO = 2, P_OFFLINE_PHONE = 3, P_CONNECTING = 4, P_TAKEN = 5, P_HANG = 6, P_CLAIM = 7, P_RETURNED = 8, P_TAKE = 10 };
constexpr uint8_t FIRST = 1, LAST = 2;

inline uint32_t be32(const uint8_t* p) { return static_cast<uint32_t>(p[0]) << 24 | static_cast<uint32_t>(p[1]) << 16 | static_cast<uint32_t>(p[2]) << 8 | p[3]; }
inline uint16_t be16(const uint8_t* p) { return static_cast<uint16_t>(p[0] << 8 | p[1]); }
inline void put32(uint8_t* p, uint32_t v) {
  p[0] = v >> 24;
  p[1] = v >> 16;
  p[2] = v >> 8;
  p[3] = v;
}

}  // namespace head
