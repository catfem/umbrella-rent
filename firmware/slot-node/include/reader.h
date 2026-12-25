// The card reader under the screen, an RC522 over SPI. Checks its own health and restarts the chip when
// it hangs, which cheap ones do. Slots have none: nothing on an umbrella needs reading.
#pragma once
#include <MFRC522.h>
#include <SPI.h>

#include "pins.h"

struct Uid {
  uint8_t len = 0;
  uint8_t b[10] = {};
  bool operator==(const Uid& o) const { return len == o.len && memcmp(b, o.b, len) == 0; }
};

class Reader {
 public:
  void begin() {
    SPI.begin(PIN_SCK, PIN_MISO, PIN_MOSI, PIN_SS);
    restart();
  }

  bool ok() const { return ok_; }

  /// True if a card answered. Works for 4, 7 and 10 byte UIDs.
  bool read(Uid& out) {
    if (!healthy()) return false;
    uint8_t atqa[2];
    uint8_t size = sizeof atqa;
    // WUPA, not REQA: a card that is still lying there has to answer again
    const auto s = chip_.PICC_WakeupA(atqa, &size);
    if (s != MFRC522::STATUS_OK && s != MFRC522::STATUS_COLLISION) return false;
    if (chip_.PICC_Select(&chip_.uid) != MFRC522::STATUS_OK) return false;
    chip_.PICC_HaltA();
    out.len = chip_.uid.size;
    memcpy(out.b, chip_.uid.uidByte, out.len);
    return out.len == 4 || out.len == 7 || out.len == 10;
  }

 private:
  void restart() {
    chip_.PCD_Init();
    // 5 ms is plenty for a card that is there, and keeps the empty polls short
    chip_.PCD_WriteRegister(MFRC522::TReloadRegH, 0x00);
    chip_.PCD_WriteRegister(MFRC522::TReloadRegL, 200);
    chip_.PCD_SetAntennaGain(MFRC522::RxGain_max);
    const uint8_t v = chip_.PCD_ReadRegister(MFRC522::VersionReg);
    ok_ = v != 0x00 && v != 0xFF;
  }

  bool healthy() {
    if (millis() - checked_ < 2000) return ok_;
    checked_ = millis();
    const uint8_t v = chip_.PCD_ReadRegister(MFRC522::VersionReg);
    const bool configured = chip_.PCD_ReadRegister(MFRC522::TReloadRegL) == 200;
    if (v == 0x00 || v == 0xFF || !configured) restart();
    else ok_ = true;
    return ok_;
  }

  MFRC522 chip_{PIN_SS, MFRC522::UNUSED_PIN};
  bool ok_ = false;
  uint32_t checked_ = 0;
};
