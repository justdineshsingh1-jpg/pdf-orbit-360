import 'dart:convert';
import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../services/nova_web_bridge.dart';
import '../services/settings_service.dart';

enum NovaWorkspaceSection {
  studyMode,
  jobsAndResume,
}

/// Hosts Nova's Study Mode (AI Teacher) and Job Search & Resume Tailor
/// directly inside the Android app using the live Nova PWA modules.
class NovaWorkspaceScreen extends StatefulWidget {
  final NovaWorkspaceSection section;

  const NovaWorkspaceScreen({super.key, required this.section});

  @override
  State<NovaWorkspaceScreen> createState() => _NovaWorkspaceScreenState();
}

class _NovaWorkspaceScreenState extends State<NovaWorkspaceScreen> {
  late final WebViewController _controller;
  bool _loading = true;
  bool _triggeredSection = false;
  bool _settingsReloaded = false;

  static const String _novaUrl =
      'https://justdineshsingh1-jpg.github.io/pdf-orbit-360/nova/';

  String get _title => widget.section == NovaWorkspaceSection.studyMode
      ? 'Nova Study Mode'
      : 'Jobs & Tailor Resume';

  String get _jsTrigger => widget.section == NovaWorkspaceSection.studyMode
      ? "try{ if(typeof openTeacher==='function') openTeacher(); }catch(e){}"
      : "try{ if(typeof openSheet==='function') openSheet('jobs'); }catch(e){}";

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFF02060C))
      ..addJavaScriptChannel(
        NovaWebBridge.fileChannel,
        onMessageReceived: (m) => _onFileMessage(m.message),
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (req) {
            final url = req.url;
            if (url.startsWith('blob:') || url.startsWith('data:')) {
              // A download the page started; fetch it inside the page and
              // hand it to the save channel.
              _controller.runJavaScript(
                'try{window.__novaSaveUrl&&window.__novaSaveUrl(${jsonEncode(url)},"")}catch(e){}',
              );
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          },
          onPageFinished: (url) => _onPageFinished(url),
        ),
      );
    _configureAndroid();
    _controller.loadRequest(Uri.parse(_novaUrl));
  }

  Future<void> _configureAndroid() async {
    final platform = _controller.platform;
    if (platform is AndroidWebViewController) {
      await platform.setAllowFileAccess(true);
      await platform.setOnShowFileSelector(_onShowFileSelector);
    }
  }

  Future<void> _onPageFinished(String url) async {
    if (!mounted) return;
    await _controller.runJavaScript(NovaWebBridge.bridgeShimJs());
    if (!_settingsReloaded && url.startsWith(_novaUrl)) {
      _settingsReloaded = true;
      final changed = await _injectSettings();
      if (changed) {
        // localStorage is per-origin, so it can only be written once the
        // Nova page has loaded; reload once so the page starts with it.
        await _controller.reload();
        return;
      }
    }
    if (!mounted) return;
    setState(() => _loading = false);
    if (!_triggeredSection) {
      _triggeredSection = true;
      await Future<void>.delayed(const Duration(milliseconds: 700));
      if (mounted) {
        await _controller.runJavaScript(_jsTrigger);
      }
    }
  }

  /// Writes the app's AI settings into the page's nv_cfg / nv_providers.
  /// Returns true when something changed.
  Future<bool> _injectSettings() async {
    final s = SettingsService.instance;
    final js = NovaWebBridge.settingsInjectionJs(
      provider: NovaWebBridge.providerEntry(
        provider: s.provider,
        apiKey: s.apiKey,
        baseUrl: s.baseUrl,
        model: s.model,
      ),
      geminiKey: NovaWebBridge.geminiKey(
        provider: s.provider,
        apiKey: s.apiKey,
        baseUrl: s.baseUrl,
      ),
    );
    try {
      final r = await _controller.runJavaScriptReturningResult(js);
      return r.toString().contains('changed');
    } catch (e) {
      debugPrint('Nova workspace settings injection failed: $e');
      return false;
    }
  }

  Future<List<String>> _onShowFileSelector(FileSelectorParams params) async {
    try {
      final types = params.acceptTypes.where((t) => t.trim().isNotEmpty);
      final imagesOnly =
          types.isNotEmpty && types.every((t) => t.startsWith('image/'));
      final type = imagesOnly ? FileType.image : FileType.any;
      if (params.mode == FileSelectorMode.openMultiple) {
        final files = await FilePicker.pickFiles(type: type);
        return files.map((f) => f.uri.toString()).toList();
      }
      final file = await FilePicker.pickFile(type: type);
      return file == null ? <String>[] : <String>[file.uri.toString()];
    } catch (e) {
      debugPrint('Nova workspace file chooser failed: $e');
      return <String>[];
    }
  }

  Future<void> _onFileMessage(String message) async {
    try {
      final data = jsonDecode(message) as Map<String, dynamic>;
      final name = NovaWebBridge.safeFileName((data['name'] ?? '').toString());
      final mime = (data['mime'] ?? 'application/octet-stream').toString();
      final bytes = base64Decode((data['b64'] ?? '').toString());
      Directory? dir;
      try {
        dir = await getDownloadsDirectory();
      } catch (_) {}
      dir ??= await getApplicationDocumentsDirectory();
      final out = Directory('${dir.path}/Nova');
      await out.create(recursive: true);
      final file = File('${out.path}/$name');
      await file.writeAsBytes(bytes, flush: true);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Saved $name')),
      );
      await SharePlus.instance.share(ShareParams(
        files: [XFile(file.path, mimeType: mime, name: name)],
        subject: name,
      ));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not save the file: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF02060C),
      appBar: AppBar(
        backgroundColor: const Color(0xFF070D18),
        foregroundColor: const Color(0xFF38BDF8),
        title: Text(
          _title,
          style: const TextStyle(
            fontWeight: FontWeight.w800,
            letterSpacing: 0.6,
          ),
        ),
        actions: [
          IconButton(
            tooltip: 'Open tool again',
            icon: const Icon(Icons.auto_fix_high_rounded),
            onPressed: () => _controller.runJavaScript(_jsTrigger),
          ),
          IconButton(
            tooltip: 'Reload',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () {
              _triggeredSection = false;
              _settingsReloaded = false;
              setState(() => _loading = true);
              _controller.reload();
            },
          ),
        ],
      ),
      body: Stack(
        children: [
          WebViewWidget(controller: _controller),
          if (_loading)
            const Center(
              child: CircularProgressIndicator(color: Color(0xFF38BDF8)),
            ),
        ],
      ),
    );
  }
}
