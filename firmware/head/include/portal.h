// First start: the head opens its own Wi-Fi, and a page asks for the school's Wi-Fi and the station key.
#pragma once
#include <DNSServer.h>
#include <WebServer.h>
#include <WiFi.h>

struct Settings {
  String ssid, user, pass, url, key;
  bool complete() const { return ssid.length() && url.length() && key.length(); }
};

/// "https://kasa.example.tw/head#CK1.secret", as the admin page shows it
inline bool readPairing(String line, Settings& s) {
  line.trim();
  const int hash = line.indexOf('#');
  if (hash < 0 || !(line.startsWith("https://") || line.startsWith("http://"))) return false;
  const String key = line.substring(hash + 1);
  if (key.indexOf('.') < 2 || key.length() < 20 || key.length() > 120) return false;
  s.url = line.substring(0, hash);
  s.key = key;
  return true;
}

class Portal {
 public:
  /// Runs until the form is filled in properly. `idle` is called in between.
  template <class F>
  void run(const String& name, const String& password, Settings& s, const char* problem, F idle) {
    WiFi.mode(WIFI_AP_STA);
    WiFi.softAP(name.c_str(), password.c_str());
    dns_.start(53, "*", WiFi.softAPIP());
    WiFi.scanNetworks(true);
    problem_ = problem;
    web_.on("/save", HTTP_POST, [&] {
      Settings n;
      n.ssid = web_.arg("ssid");
      n.user = web_.arg("user");
      n.pass = web_.arg("pass");
      if (!n.ssid.length()) problem_ = "請選擇 Wi-Fi。Pick a Wi-Fi network.";
      else if (!readPairing(web_.arg("pair"), n)) problem_ = "連線碼不對，請整段貼上。That is not the whole pairing line.";
      else {
        s = n;
        done_ = true;
        web_.send(200, "text/html; charset=utf-8", page("<h1>好了，螢幕會自己接手</h1><p>Done. The screen takes over from here.</p>"));
        return;
      }
      web_.send(200, "text/html; charset=utf-8", form());
    });
    // Phones ask all sorts of addresses to find out if this network leads anywhere: they all get the form
    web_.onNotFound([this] { web_.send(200, "text/html; charset=utf-8", form()); });
    web_.begin();
    while (!done_) {
      dns_.processNextRequest();
      web_.handleClient();
      idle();
      delay(5);
    }
    for (const uint32_t t = millis(); millis() - t < 1500;) web_.handleClient(), delay(5);
    web_.stop();
    dns_.stop();
    WiFi.softAPdisconnect(true);
  }

 private:
  static String escape(String t) {
    t.replace("&", "&amp;");
    t.replace("<", "&lt;");
    t.replace("\"", "&quot;");
    return t;
  }

  static String page(const String& body) {
    return String(F("<!doctype html><html lang=zh-Hant><meta charset=utf-8><meta name=viewport content='width=device-width'><title>CKasa</title><style>"
                    "body{font:17px/1.6 system-ui;margin:0 auto;padding:20px;max-width:420px;background:#e3eaea;color:#17262b}h1{font-size:24px;margin:0 0 12px}"
                    "label{display:block;margin:14px 0 4px;font-weight:600}small{color:#4b5f65;font-weight:400}input,select,textarea,button{box-sizing:border-box;width:100%;font:inherit;padding:11px;border:1px solid #9fb0b3;border-radius:10px;background:#fff}"
                    "button{margin-top:20px;background:#a63d2f;border:0;color:#fff;font-weight:700}.bad{background:#f7dcd7;color:#7d2519;padding:10px 14px;border-radius:10px}</style>")) +
           body;
  }

  String form() {
    String o = F("<h1>設定雨傘站 <small>Set up this station</small></h1>");
    if (problem_.length()) o += "<p class=bad>" + problem_ + "</p>";
    o += F("<form method=post action=/save><label>學校的 Wi-Fi <small>School Wi-Fi (2.4 GHz)</small></label><input name=ssid list=nets maxlength=32 required><datalist id=nets>");
    const int n = WiFi.scanComplete();
    for (int i = 0; i < n && i < 25; i++)
      if (WiFi.SSID(i).length()) o += "<option value=\"" + escape(WiFi.SSID(i)) + "\">";
    o += F("</datalist><label>Wi-Fi 密碼 <small>Password</small></label><input name=pass type=password maxlength=64>"
           "<label>帳號 <small>只有要輸入帳號的 Wi-Fi 才填。User name, only if this Wi-Fi asks for one</small></label><input name=user maxlength=64 autocapitalize=off>"
           "<label>連線碼 <small>管理頁「站點」給的那一行。The line from the admin page</small></label><textarea name=pair rows=4 required autocapitalize=off placeholder='https://.../head#CK1....'></textarea>"
           "<button>存起來 Save</button></form>");
    return page(o);
  }

  DNSServer dns_;
  WebServer web_{80};
  String problem_;
  bool done_ = false;
};
