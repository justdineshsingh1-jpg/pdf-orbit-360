import 'package:flutter_test/flutter_test.dart';

import 'package:private_agent/services/nova_web_bridge.dart';

void main() {
  group('NovaWebBridge', () {
    test('Gemini settings become a native gemini provider and nv_cfg key', () {
      final p = NovaWebBridge.providerEntry(
        provider: 'gemini',
        apiKey: ' AIzaKey ',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        model: 'gemini-4-hydrogen',
      )!;
      expect(p['type'], 'gemini');
      expect(p['baseUrl'], NovaWebBridge.geminiNativeBaseUrl);
      expect(p['apiKey'], 'AIzaKey');
      expect(p['role'], 'primary');
      expect(p['enabled'], isTrue);
      expect(p['tools'], isTrue);
      expect(
          NovaWebBridge.geminiKey(
              provider: 'gemini', apiKey: 'AIzaKey', baseUrl: ''),
          'AIzaKey');
    });

    test('Other hosted providers are openai-compatible with no Gemini key', () {
      final p = NovaWebBridge.providerEntry(
        provider: 'deepseek',
        apiKey: 'sk-1',
        baseUrl: 'https://api.deepseek.com/v1',
        model: 'deepseek-flash',
      )!;
      expect(p['type'], 'openai-compatible');
      expect(p['baseUrl'], 'https://api.deepseek.com/v1');
      expect(p['model'], 'deepseek-flash');
      expect(
          NovaWebBridge.geminiKey(
              provider: 'deepseek',
              apiKey: 'sk-1',
              baseUrl: 'https://api.deepseek.com/v1'),
          isNull);
    });

    test('No key or local provider gives no entry', () {
      expect(
          NovaWebBridge.providerEntry(
              provider: 'openai', apiKey: '', baseUrl: 'x', model: 'y'),
          isNull);
      expect(
          NovaWebBridge.providerEntry(
              provider: 'ollama', apiKey: 'k', baseUrl: 'x', model: 'y'),
          isNull);
    });

    test('Injection JS sets mode nova and only TvBridge.saveFile', () {
      final js = NovaWebBridge.settingsInjectionJs(geminiKey: 'k');
      expect(js, contains('cfg.mode = "nova"'));
      expect(js, contains('"k"'));
      final shim = NovaWebBridge.bridgeShimJs();
      expect(shim, contains('TvBridge.saveFile'));
      expect(shim, isNot(contains('AndroidBridge')));
    });

    test('safeFileName strips separators', () {
      expect(NovaWebBridge.safeFileName('../a/b:c.pdf'), '.._a_b_c.pdf');
      expect(NovaWebBridge.safeFileName(''), 'nova-file');
    });
  });
}
