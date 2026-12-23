import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import '../services/jarvis_service.dart';
import '../services/settings_service.dart';
import '../services/voice_service.dart';

class Avatar3dHudWidget extends StatefulWidget {
  const Avatar3dHudWidget({super.key});

  @override
  State<Avatar3dHudWidget> createState() => _Avatar3dHudWidgetState();
}

class _Avatar3dHudWidgetState extends State<Avatar3dHudWidget> {
  late final WebViewController _ctrl;
  final JarvisService _jarvis = JarvisService.instance;
  JarvisPhase _lastPhase = JarvisPhase.idle;
  String _lastSpoken = '';
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    _ctrl = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFF050A14))
      ..addJavaScriptChannel(
        'NovaAvatarBridge',
        onMessageReceived: (JavaScriptMessage msg) {
          try {
            final data = jsonDecode(msg.message) as Map<String, dynamic>;
            if (data['type'] == 'face') {
              final isMale = data['gender'] == 'M';
              SettingsService.instance.setJarvisNeuralVoice(
                  isMale ? 'en-GB-RyanNeural' : 'en-GB-SoniaNeural');
              SettingsService.instance
                  .setJarvisVoice(isMale ? 'paul' : 'friday');
              VoiceService.instance
                  .reconfigureVoice(isMale ? 'paul' : 'friday');
            }
          } catch (_) {}
        },
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageFinished: (_) {
            _ready = true;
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
          Positioned(
            top: 8,
            right: 8,
            child: Material(
              color: const Color(0x9906121F),
              borderRadius: BorderRadius.circular(18),
              child: InkWell(
                borderRadius: BorderRadius.circular(18),
                onTap: () =>
                    _ctrl.runJavaScript('window.avatarNext && window.avatarNext()'),
                child: const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.face_retouching_natural,
                          size: 16, color: Color(0xFF38BDF8)),
                      SizedBox(width: 5),
                      Text('Switch Face',
                          style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFFDBEAFE))),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
