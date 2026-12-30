import 'package:flutter_test/flutter_test.dart';

import 'package:private_agent/services/ai_service.dart';
import 'package:private_agent/services/multi_task_service.dart';
import 'package:private_agent/services/settings_service.dart';

void main() {
  group('MultiTaskDecouplerService.parseTaskTime', () {
    final now = DateTime(2026, 12, 27, 10, 30);

    test('24-hour time later today', () {
      expect(MultiTaskDecouplerService.parseTaskTime('16:00', now: now),
          DateTime(2026, 12, 27, 16, 0));
    });

    test('12-hour times with am/pm', () {
      expect(MultiTaskDecouplerService.parseTaskTime('4:00 PM', now: now),
          DateTime(2026, 12, 27, 16, 0));
      expect(MultiTaskDecouplerService.parseTaskTime('4pm', now: now),
          DateTime(2026, 12, 27, 16, 0));
      expect(MultiTaskDecouplerService.parseTaskTime('12 am', now: now),
          DateTime(2026, 12, 28, 0, 0));
      expect(MultiTaskDecouplerService.parseTaskTime('12:15 pm', now: now),
          DateTime(2026, 12, 27, 12, 15));
    });

    test('time already past rolls to tomorrow', () {
      expect(MultiTaskDecouplerService.parseTaskTime('9:00', now: now),
          DateTime(2026, 12, 28, 9, 0));
    });

    test('ISO date-time is returned as given', () {
      expect(
          MultiTaskDecouplerService.parseTaskTime('2027-01-02T08:15:00',
              now: now),
          DateTime(2027, 1, 2, 8, 15));
    });

    test('invalid input returns null', () {
      expect(MultiTaskDecouplerService.parseTaskTime('', now: now), isNull);
      expect(MultiTaskDecouplerService.parseTaskTime('soon', now: now),
          isNull);
      expect(MultiTaskDecouplerService.parseTaskTime('25:00', now: now),
          isNull);
      expect(MultiTaskDecouplerService.parseTaskTime('13 pm', now: now),
          isNull);
    });
  });

  group('AiService.isModelUnavailableError', () {
    test('retired or unknown model errors are detected', () {
      expect(
          AiService.isModelUnavailableError(
              404, '{"error":{"message":"models/gemini-2.0-flash is not found"}}'),
          isTrue);
      expect(
          AiService.isModelUnavailableError(
              400, '{"error":{"code":"model_not_found"}}'),
          isTrue);
      expect(
          AiService.isModelUnavailableError(
              410, 'The model gpt-4o-mini has been retired'),
          isTrue);
      expect(
          AiService.isModelUnavailableError(
              403, 'Your key does not have access to model gpt-6-luna'),
          isTrue);
    });

    test('other errors are not treated as model errors', () {
      expect(AiService.isModelUnavailableError(401, 'model not found'),
          isFalse);
      expect(AiService.isModelUnavailableError(500, 'model not found'),
          isFalse);
      expect(AiService.isModelUnavailableError(400, 'Invalid API key'),
          isFalse);
      expect(AiService.isModelUnavailableError(429, 'rate limit for model'),
          isFalse);
    });
  });

  group('SettingsService model ids', () {
    test('retired ids map to current ones', () {
      expect(SettingsService.currentModelId('gemini-2.0-flash'),
          'gemini-4-hydrogen');
      expect(SettingsService.currentModelId('deepseek-chat'), 'deepseek-flash');
      expect(SettingsService.currentModelId('gpt-5-mini'), 'gpt-6-luna');
      expect(SettingsService.currentModelId('gpt-6-luna'), 'gpt-6-luna');
      expect(SettingsService.currentModelId('google/gemini-2.0-flash'),
          'google/gemini-2.0-flash');
    });

    test('presets use the first fallback model', () {
      for (final id in ['gemini', 'openai', 'deepseek']) {
        expect(SettingsService.providers[id]!.model,
            SettingsService.modelFallbacks[id]!.first);
      }
    });
  });
}
