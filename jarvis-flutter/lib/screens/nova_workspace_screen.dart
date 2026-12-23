import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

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
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageFinished: (_) async {
            if (!mounted) return;
            setState(() => _loading = false);
            if (!_triggeredSection) {
              _triggeredSection = true;
              await Future<void>.delayed(const Duration(milliseconds: 700));
              if (mounted) {
                await _controller.runJavaScript(_jsTrigger);
              }
            }
          },
        ),
      )
      ..loadRequest(
        Uri.parse('https://justdineshsingh1-jpg.github.io/pdf-orbit-360/nova/'),
      );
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
