// ESP32-C3 SuperMini. Same table as hardware/SPEC.md.
// GPIO 2, 8 and 9 decide how the chip boots, so nothing is connected to them.
#pragma once

constexpr int PIN_SEATED = 0;
constexpr int PIN_LOCKED = 1;
constexpr int PIN_PIXELS = 3;
constexpr int PIN_SCK = 4;
constexpr int PIN_MISO = 5;
constexpr int PIN_MOSI = 6;
constexpr int PIN_SS = 7;
constexpr int PIN_SERVO = 10;   // slot
constexpr int PIN_BUZZER = 10;  // kiosk reader
constexpr int PIN_BUS_RX = 20;
constexpr int PIN_BUS_TX = 21;

#if NODE_KIOSK
constexpr int PIXELS = 12;
#else
constexpr int PIXELS = 5;
#endif

// Servo pulse widths in microseconds: rest, and 90 degrees further on a servo that turns 180 over
// 500 to 2500. The hook only clears the collar from about 85 degrees, so check it on the bench and
// raise OPEN if yours turns less.
constexpr int SERVO_REST_US = 1000;
constexpr int SERVO_OPEN_US = 2000;
