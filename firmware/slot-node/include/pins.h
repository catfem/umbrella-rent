// ESP32-C3 SuperMini on the CKasa board (hardware/pcb). Same table as hardware/SPEC.md.
// GPIO 2, 8 and 9 decide how the chip boots, so nothing is connected to them.
#pragma once

constexpr int PIN_LOCKED = 0;
constexpr int PIN_SEATED = 1;
constexpr int PIN_PIXELS = 3;
constexpr int PIN_SERVO = 4;   // slot
constexpr int PIN_BUZZER = 4;  // card reader, on the same pin of the servo plug
// SPI for the card reader. A slot leaves these four free.
constexpr int PIN_SS = 5;
constexpr int PIN_SCK = 6;
constexpr int PIN_MOSI = 7;
constexpr int PIN_MISO = 10;
constexpr int PIN_BUS_RX = 20;
constexpr int PIN_BUS_TX = 21;

#if NODE_KIOSK
constexpr int PIXELS = 5;  // a bar over the card target
#else
constexpr int PIXELS = 2;  // the window's two ends. Both sides of the slot show the same.
#endif

// Servo pulse widths in microseconds: rest, and 90 degrees further on a servo that turns 180 over
// 500 to 2500. The hook only clears the shaft from about 85 degrees, so check it on the bench and
// raise OPEN if yours turns less.
constexpr int SERVO_REST_US = 1000;
constexpr int SERVO_OPEN_US = 2000;
