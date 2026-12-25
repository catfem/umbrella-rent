// Every state differs in movement as well as colour, so it reads without colour vision.
#pragma once
#include <Adafruit_NeoPixel.h>

#include "bus_protocol.h"
#include "pins.h"

class Lights {
 public:
  void begin() {
    px_.begin();
    px_.clear();
    px_.show();
  }

  void set(uint8_t light) {
    if (light == mode_) return;
    mode_ = light;
    since_ = millis();
  }

  void draw() {
    const uint32_t now = millis();
    if (now - drawn_ < 25) return;
    drawn_ = now;
    const uint32_t t = now - since_;
    for (int i = 0; i < PIXELS; i++) px_.setPixelColor(i, colour(i, t));
    px_.show();
  }

 private:
  static uint32_t rgb(float r, float g, float b, float k) {
    return Adafruit_NeoPixel::Color(static_cast<uint8_t>(r * k), static_cast<uint8_t>(g * k), static_cast<uint8_t>(b * k));
  }
  static float wave(uint32_t t, uint32_t period) { return 0.5f - 0.5f * cosf(2.0f * PI * (t % period) / period); }

  uint32_t colour(int i, uint32_t t) const {
    using namespace bus;
    switch (mode_) {
      case L_READY:  // an umbrella hangs here: calm
        return rgb(24, 70, 74, 0.35f);
      case L_FREE:  // empty: breathes slowly, like an open door
        return rgb(90, 80, 60, 0.12f + 0.4f * wave(t, 3600));
      case L_TAKE: {  // bright, running outward: this one, pull
        const float k = wave(t + 900 - abs(2 * i - (PIXELS - 1)) * 90, 900);
        return rgb(20, 220, 90, 0.35f + 0.65f * k);
      }
      case L_READING:
        return static_cast<int>(t / 80) % PIXELS == i ? rgb(160, 160, 160, 0.8f) : 0;
      case L_THANKS:  // fills up once
        return t / 70 >= static_cast<uint32_t>(i) ? rgb(20, 200, 90, 0.7f) : 0;
      case L_ERROR:  // two short blinks, pause
        return (t % 1600 < 160 || (t % 1600 > 320 && t % 1600 < 480)) ? rgb(220, 30, 10, 0.7f) : 0;
      case L_IDENTIFY:
        return (t / 200) % 2 == static_cast<uint32_t>(i % 2) ? rgb(30, 80, 230, 0.9f) : 0;
      case L_TAP: {  // a comet running along the bar: put your card here. On a slot: this one waits for a card
        const float d = fmodf(i - t / 110.0f + PIXELS * 1000.0f, PIXELS) / PIXELS;
        return rgb(150, 150, 130, 0.12f + 0.75f * d * d * d);
      }
      case L_HANG: {  // bright, running inward: hang it up here
        const float k = wave(t + abs(2 * i - (PIXELS - 1)) * 90, 900);
        return rgb(230, 170, 60, 0.35f + 0.65f * k);
      }
      default:
        return 0;
    }
  }

  Adafruit_NeoPixel px_{PIXELS, PIN_PIXELS, NEO_GRB + NEO_KHZ800};
  uint8_t mode_ = bus::L_OFF;
  uint32_t since_ = 0, drawn_ = 0;
};
