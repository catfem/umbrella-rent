// Listens for the beacons in the locator umbrellas.
//
// The master sends the addresses it is looking for, and everything else is dropped here, in
// the radio callback. Students' phones and earphones are never stored or passed on.
#pragma once
#include <NimBLEDevice.h>

#include "bus_protocol.h"

class Beacons : public NimBLEScanCallbacks {
 public:
  void begin() {
    NimBLEDevice::init("");
    NimBLEScan* s = NimBLEDevice::getScan();
    s->setScanCallbacks(this, true);
    s->setActiveScan(false);
    // One third of the time: enough to catch a beacon that speaks once a second
    s->setInterval(150);
    s->setWindow(50);
    s->setMaxResults(0);
    s->start(0, false);
  }

  /// [page, address x 10]. Page 0 starts a new list.
  void watch(const uint8_t* p, uint8_t len) {
    if (len == 0) return;
    portENTER_CRITICAL(&mux_);
    if (p[0] == 0) n_ = 0;
    for (uint8_t i = 1; i + 6 <= len && n_ < MAX; i += 6, n_++) {
      memcpy(list_[n_].addr, p + i, 6);
      list_[n_].rssi = 0;
    }
    portEXIT_CRITICAL(&mux_);
  }

  /// Writes address + signed RSSI for each beacon heard since the last call.
  uint8_t take(uint8_t* out, uint8_t max) {
    uint8_t len = 0;
    portENTER_CRITICAL(&mux_);
    for (uint8_t i = 0; i < n_ && len + 7 <= max; i++) {
      if (list_[i].rssi == 0) continue;
      memcpy(out + len, list_[i].addr, 6);
      out[len + 6] = static_cast<uint8_t>(list_[i].rssi);
      list_[i].rssi = 0;
      len += 7;
    }
    portEXIT_CRITICAL(&mux_);
    return len;
  }

  void onResult(const NimBLEAdvertisedDevice* d) override {
    const uint8_t* le = d->getAddress().getVal();  // little endian
    uint8_t addr[6];
    for (int i = 0; i < 6; i++) addr[i] = le[5 - i];
    portENTER_CRITICAL(&mux_);
    for (uint8_t i = 0; i < n_; i++) {
      if (memcmp(list_[i].addr, addr, 6) != 0) continue;
      const int8_t r = d->getRSSI() >= 0 ? -1 : d->getRSSI();
      if (list_[i].rssi == 0 || r > list_[i].rssi) list_[i].rssi = r;
      break;
    }
    portEXIT_CRITICAL(&mux_);
  }

 private:
  static constexpr uint8_t MAX = 100;
  struct Seen {
    uint8_t addr[6];
    int8_t rssi;
  };
  Seen list_[MAX] = {};
  uint8_t n_ = 0;
  portMUX_TYPE mux_ = portMUX_INITIALIZER_UNLOCKED;
};
