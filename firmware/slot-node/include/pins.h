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

// Servo pulse widths in microseconds, for a servo that turns 180 degrees over 500 to 2500: out of the way at 0, beside the shut
// hook at 14 (nobody can lever it open), hook pushed open at 73. Never beyond 80 (1890): the arm would meet the wall. Never below 0:
// at -5 it touches the lever. At 70 it points straight to the front. Every slot is set on the desk, see arm.h and ASSEMBLY.md.
constexpr int SERVO_FREE_US = 1000;
constexpr int SERVO_BOLT_US = 1156;
constexpr int SERVO_OPEN_US = 1811;
constexpr int SERVO_STRAIGHT_US = 1778;
