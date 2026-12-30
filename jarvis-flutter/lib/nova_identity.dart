/// Nova is the app's single, fixed assistant identity.
///
/// Everything the user sees or hears, and every system prompt sent to the
/// model, names the assistant through these constants. Older builds (ported
/// from Jarvis-1.0.2) could switch between "Nova" and "J.A.R.V.I.S." through
/// the app mode, the personality archetype, the HUD style and the avatar's
/// male/female voice switch; those switches are gone or no longer rename it.
class NovaIdentity {
  NovaIdentity._();

  static const String name = 'Nova';
  static const String upper = 'NOVA';
  static const String creator = 'Dinesh Kumar Singh';
  static const String wakePhrase = 'Hey Nova';
  static const String standbyStatus = 'STANDBY // SAY "HEY NOVA"';

  /// Appended to persona / system prompts so the model never adopts another
  /// assistant name, even if an older memory or chat history mentions one.
  static const String identityRule =
      'IDENTITY: Your name is Nova and only Nova. Never call yourself Jarvis, '
      'J.A.R.V.I.S., Friday or any other assistant name, even if earlier '
      'messages, memories or the user use another name. You were built by '
      '$creator.';

  /// Matches every legacy name the assistant used before Nova became fixed.
  static final RegExp legacyName = RegExp(
    r'\bJ\s*\.?\s*A\s*\.?\s*R\s*\.?\s*V\s*\.?\s*I\s*\.?\s*S\b\.?|\bjarvis\b',
    caseSensitive: false,
  );

  /// Rewrites any legacy assistant name in [text] to Nova (used on model
  /// output and spoken text as a last line of defence).
  static String scrub(String text) {
    if (text.isEmpty) return text;
    return text.replaceAllMapped(legacyName, (m) {
      final s = m.group(0)!;
      final letters = s.replaceAll(RegExp(r'[^A-Za-z]'), '');
      return letters == letters.toUpperCase() ? upper : name;
    });
  }
}
