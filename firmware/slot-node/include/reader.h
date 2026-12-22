// RC522 over SPI. Checks its own health and restarts the chip when it hangs, which cheap ones do.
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

  void field(bool on) {
    if (on == field_) return;
    field_ = on;
    if (on) chip_.PCD_AntennaOn();
    else chip_.PCD_AntennaOff();
    delay(5);
  }

  /// True if a tag answered. Works for 4 and 7 byte UIDs: EasyCard and NTAG.
  bool read(Uid& out) {
    if (!healthy()) return false;
    uint8_t atqa[2];
    uint8_t size = sizeof atqa;
    // WUPA, not REQA: a tag that is still lying there has to answer again
    const auto s = chip_.PICC_WakeupA(atqa, &size);
    if (s != MFRC522::STATUS_OK && s != MFRC522::STATUS_COLLISION) return false;
    if (chip_.PICC_Select(&chip_.uid) != MFRC522::STATUS_OK) return false;
    chip_.PICC_HaltA();
    // Phones make up a new UID starting with 08 for every tap. It would never match anything.
    if (chip_.uid.size == 4 && chip_.uid.uidByte[0] == 0x08) return false;
    out.len = chip_.uid.size;
    memcpy(out.b, chip_.uid.uidByte, out.len);
    return out.len == 4 || out.len == 7 || out.len == 10;
  }

 private:
  void restart() {
    chip_.PCD_Init();
    // 5 ms is plenty for a tag that is there, and keeps the empty polls short
    chip_.PCD_WriteRegister(MFRC522::TReloadRegH, 0x00);
    chip_.PCD_WriteRegister(MFRC522::TReloadRegL, 200);
    chip_.PCD_SetAntennaGain(MFRC522::RxGain_max);
    field_ = true;
    const uint8_t v = chip_.PCD_ReadRegister(MFRC522::VersionReg);
    ok_ = v != 0x00 && v != 0xFF;
  }

  bool healthy() {
    if (millis() - checked_ < 2000) return ok_;
    checked_ = millis();
    const uint8_t v = chip_.PCD_ReadRegister(MFRC522::VersionReg);
    const bool configured = chip_.PCD_ReadRegister(MFRC522::TReloadRegL) == 200;
    if (v == 0x00 || v == 0xFF || !configured) {
      const bool wanted = field_;
      restart();
      if (!wanted) field(false);
    } else {
      ok_ = true;
    }
    return ok_;
  }

  MFRC522 chip_{PIN_SS, MFRC522::UNUSED_PIN};
  bool ok_ = false, field_ = false;
  uint32_t checked_ = 0;
};
