import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';

class AppUpdateInfo {
  final String version;
  final int build;
  final String apkUrl;
  final String notes;
  const AppUpdateInfo({
    required this.version,
    required this.build,
    required this.apkUrl,
    required this.notes,
  });
}

class AppUpdateService {
  AppUpdateService._();
  static final AppUpdateService instance = AppUpdateService._();

  static const String currentVersion = '1.4.0';
  static const int currentBuild = 7;
  static const String _manifestUrl =
      'https://justdineshsingh1-jpg.github.io/pdf-orbit-360/jarvis-flutter/latest.json';

  bool _checkedThisSession = false;

  Future<AppUpdateInfo?> checkForUpdate({bool force = false}) async {
    if (_checkedThisSession && !force) return null;
    _checkedThisSession = true;
    try {
      final res = await http
          .get(Uri.parse('$_manifestUrl?t=${DateTime.now().millisecondsSinceEpoch}'))
          .timeout(const Duration(seconds: 6));
      if (res.statusCode != 200) return null;
      final j = jsonDecode(res.body) as Map<String, dynamic>;
      final build = (j['build'] as num?)?.toInt() ?? 0;
      final ver = (j['version'] ?? '').toString();
      final apk = (j['apk'] ?? '').toString();
      if (apk.isEmpty) return null;
      if (build > currentBuild || _isNewer(ver, currentVersion)) {
        return AppUpdateInfo(
          version: ver,
          build: build,
          apkUrl: apk,
          notes: (j['notes'] ?? '').toString(),
        );
      }
    } catch (_) {}
    return null;
  }

  static bool _isNewer(String remote, String local) {
    final r = remote.split('.').map((e) => int.tryParse(e) ?? 0).toList();
    final l = local.split('.').map((e) => int.tryParse(e) ?? 0).toList();
    for (int i = 0; i < 3; i++) {
      final rv = i < r.length ? r[i] : 0;
      final lv = i < l.length ? l[i] : 0;
      if (rv != lv) return rv > lv;
    }
    return false;
  }

  Future<void> promptIfAvailable(BuildContext context, {bool force = false}) async {
    final info = await checkForUpdate(force: force);
    if (info == null || !context.mounted) return;
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: const Color(0xFF0A1929),
        title: Text('?? Update Available (v${info.version})',
            style: const TextStyle(color: Color(0xFF38BDF8), fontSize: 17)),
        content: Text(
          info.notes.isNotEmpty
              ? info.notes
              : 'A newer Jarvis APK build is ready to download and install.',
          style: const TextStyle(color: Color(0xFFDBEAFE), fontSize: 13.5),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Later', style: TextStyle(color: Color(0xFF7FA3C2))),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF38BDF8), foregroundColor: Colors.black),
            onPressed: () async {
              Navigator.of(ctx).pop();
              final uri = Uri.parse(info.apkUrl);
              await launchUrl(uri, mode: LaunchMode.externalApplication);
            },
            child: const Text('Update Now'),
          ),
        ],
      ),
    );
  }
}
