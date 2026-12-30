import 'dart:convert';

/// Builds the JavaScript that hands the Android app's AI settings and a small
/// native bridge to the Nova web modules (Study Mode, Jobs & Resume Tailor)
/// running inside a WebView.
///
/// Kept free of Flutter and plugin imports so it can be unit tested.
class NovaWebBridge {
  NovaWebBridge._();

  /// Name of the JavaScriptChannel that receives files saved by the page.
  static const String fileChannel = 'NovaFileChannel';

  /// Id of the provider entry the app writes into the page's `nv_providers`.
  static const String providerId = 'nova_android_app';

  /// Native Gemini endpoint the web app expects for `type: "gemini"`.
  static const String geminiNativeBaseUrl =
      'https://generativelanguage.googleapis.com/v1beta';

  /// The `nv_providers` entry for the app's configured provider, or null when
  /// no API key is set (local providers like Ollama are not reachable from
  /// the page, so they are skipped too).
  static Map<String, dynamic>? providerEntry({
    required String provider,
    required String apiKey,
    required String baseUrl,
    required String model,
  }) {
    final key = apiKey.trim();
    if (key.isEmpty || provider == 'ollama') return null;
    final isGemini = provider == 'gemini' ||
        baseUrl.contains('generativelanguage.googleapis.com');
    return {
      'id': providerId,
      'preset': isGemini ? 'gemini' : (provider == 'openai' ? 'openai' : 'custom'),
      'type': isGemini ? 'gemini' : 'openai-compatible',
      'name': isGemini ? 'Gemini (Nova app)' : 'Nova app (${provider.isEmpty ? 'custom' : provider})',
      'baseUrl': isGemini ? geminiNativeBaseUrl : baseUrl.trim(),
      'apiKey': key,
      'model': model.trim(),
      'enabled': true,
      'role': 'primary',
      'tools': true,
    };
  }

  /// Gemini key for the page's `nv_cfg.key`, when the app uses Gemini.
  static String? geminiKey({
    required String provider,
    required String apiKey,
    required String baseUrl,
  }) {
    final key = apiKey.trim();
    if (key.isEmpty) return null;
    final isGemini = provider == 'gemini' ||
        baseUrl.contains('generativelanguage.googleapis.com');
    return isGemini ? key : null;
  }

  /// JavaScript that merges the app's settings into the page's localStorage
  /// and evaluates to "changed" when anything was written (so the caller can
  /// reload once and let the page start with them), else "same".
  static String settingsInjectionJs({
    Map<String, dynamic>? provider,
    String? geminiKey,
  }) {
    final p = jsonEncode(provider);
    final k = jsonEncode(geminiKey);
    return '''
(function(){
  try {
    var changed = false;
    var prov = $p, key = $k;
    var cfgRaw = localStorage.getItem("nv_cfg");
    var cfg = {}; try { cfg = JSON.parse(cfgRaw || "{}") || {}; } catch(e) { cfg = {}; }
    if (key && cfg.key !== key) { cfg.key = key; changed = true; }
    if (cfg.mode !== "nova") { cfg.mode = "nova"; changed = true; }
    if (changed || cfgRaw == null) { localStorage.setItem("nv_cfg", JSON.stringify(cfg)); }
    if (prov) {
      var list = []; try { list = JSON.parse(localStorage.getItem("nv_providers") || "[]"); } catch(e) { list = []; }
      if (!Array.isArray(list)) list = [];
      var before = JSON.stringify(list);
      list = list.filter(function(x){ return x && x.id !== prov.id; });
      list.forEach(function(x){ if (x.role === "primary") x.role = ""; });
      list.unshift(prov);
      var after = JSON.stringify(list);
      if (after !== before) { localStorage.setItem("nv_providers", after); changed = true; }
    }
    return changed ? "changed" : "same";
  } catch(e) { return "error:" + e; }
})();
''';
  }

  /// JavaScript that gives the page `window.TvBridge.saveFile` (and nothing
  /// else on TvBridge, and never `window.AndroidBridge`), and routes `blob:`
  /// / `data:` downloads through the same channel.
  static String bridgeShimJs() => '''
(function(){
  if (window.__novaShim) return; window.__novaShim = true;
  var ch = window.$fileChannel;
  if (!ch) return;
  window.TvBridge = window.TvBridge || {};
  window.TvBridge.saveFile = function(name, b64, mime){
    try { ch.postMessage(JSON.stringify({name: String(name||"nova-file"), b64: String(b64||""), mime: String(mime||"application/octet-stream")})); return true; }
    catch(e) { return false; }
  };
  function send(url, name){
    fetch(url).then(function(r){ return r.blob(); }).then(function(b){
      var fr = new FileReader();
      fr.onload = function(){ var s = String(fr.result||""); var i = s.indexOf(",");
        window.TvBridge.saveFile(name || "nova-download", i >= 0 ? s.slice(i+1) : s, b.type || "application/octet-stream"); };
      fr.readAsDataURL(b);
    }).catch(function(){});
  }
  window.__novaSaveUrl = send;
  function hook(a){
    var h = a && a.getAttribute && a.getAttribute("href") || (a && a.href) || "";
    if (/^(blob:|data:)/i.test(h)) { send(a.href, a.getAttribute("download") || ""); return true; }
    return false;
  }
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function(){ if (hook(this)) return; return origClick.apply(this, arguments); };
  document.addEventListener("click", function(ev){
    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (a && hook(a)) { ev.preventDefault(); ev.stopPropagation(); }
  }, true);
})();
''';

  /// Strips path separators and control characters from a page-supplied name.
  static String safeFileName(String name) {
    var n = name.replaceAll(RegExp(r'[\\/:*?"<>|\x00-\x1F]'), '_').trim();
    if (n.isEmpty || n == '.' || n == '..') n = 'nova-file';
    if (n.length > 120) n = n.substring(n.length - 120);
    return n;
  }
}
