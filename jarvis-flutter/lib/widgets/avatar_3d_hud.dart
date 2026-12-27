import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import '../services/jarvis_service.dart';

class Avatar3dHudWidget extends StatefulWidget {
  const Avatar3dHudWidget({super.key});

  @override
  State<Avatar3dHudWidget> createState() => _Avatar3dHudWidgetState();
}

/// Face id of Nova in nova/avatar-hud.html (FACES.avaturn, label "Nova").
const String _novaFaceId = 'avaturn';

/// Stores Nova's face as the hosted page's remembered face.
const String _pinNovaFaceJs =
    'try{localStorage.setItem("hud_face","$_novaFaceId");}catch(e){}';

class _Avatar3dHudWidgetState extends State<Avatar3dHudWidget> {
  late final WebViewController _ctrl;
  final JarvisService _jarvis = JarvisService.instance;
  JarvisPhase _lastPhase = JarvisPhase.idle;
  String _lastSpoken = '';
  bool _ready = false;
  bool _reloadedForNovaFace = false;

  @override
  void initState() {
    super.initState();
    _ctrl = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFF050A14))
      ..addJavaScriptChannel(
        'NovaAvatarBridge',
        onMessageReceived: (JavaScriptMessage msg) {
          // Nova has one fixed face and voice. The hosted HUD page remembers
          // the last face it showed (it used to rotate to "Alex (Male)", which
          // also switched the voice to the male Jarvis profile). If it reports
          // any face other than Nova's, steer it back instead of changing voice.
          try {
            final data = jsonDecode(msg.message) as Map<String, dynamic>;
            if (data['type'] == 'face' &&
                data['id'] != _novaFaceId &&
                !_reloadedForNovaFace) {
              _reloadedForNovaFace = true;
              _ctrl
                  .runJavaScript(_pinNovaFaceJs)
                  .then((_) => _ctrl.reload())
                  .catchError((_) {});
            }
          } catch (_) {}
        },
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageFinished: (_) {
            _ready = true;
            _ctrl.runJavaScript(_pinNovaFaceJs);
            _syncPhase(_jarvis.phase);
          },
        ),
      )
      ..loadRequest(Uri.parse(
          'https://justdineshsingh1-jpg.github.io/pdf-orbit-360/nova/avatar-hud.html'));
    _jarvis.addListener(_onJarvisChanged);
  }

  @override
  void dispose() {
    _jarvis.removeListener(_onJarvisChanged);
    super.dispose();
  }

  void _onJarvisChanged() {
    if (!_ready) return;
    final p = _jarvis.phase;
    if (p != _lastPhase) {
      _lastPhase = p;
      _syncPhase(p);
    }
    if (p == JarvisPhase.speaking) {
      final sp = _jarvis.lastJarvisSpeech;
      if (sp.isNotEmpty && sp != _lastSpoken) {
        _lastSpoken = sp;
        _ctrl.runJavaScript(
            'window.avatarSpeak && window.avatarSpeak(${jsonEncode(sp)})');
      }
    }
  }

  void _syncPhase(JarvisPhase p) {
    final name = switch (p) {
      JarvisPhase.listening => 'listening',
      JarvisPhase.thinking => 'thinking',
      JarvisPhase.speaking => 'speaking',
      _ => 'idle',
    };
    _ctrl.runJavaScript(
        'window.avatarSetState && window.avatarSetState(${jsonEncode(name)})');
  }

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(20),
      child: Stack(
        children: [
          WebViewWidget(controller: _ctrl),
        ],
      ),
    );
  }
}
