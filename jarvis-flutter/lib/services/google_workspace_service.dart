import 'dart:convert';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'settings_service.dart';

class WorkspaceDriveFile {
  final String id;
  final String name;
  final String mimeType;
  final String webViewLink;

  const WorkspaceDriveFile({
    required this.id,
    required this.name,
    required this.mimeType,
    required this.webViewLink,
  });
}

class WorkspaceEmailSummary {
  final String id;
  final String from;
  final String subject;
  final String snippet;

  const WorkspaceEmailSummary({
    required this.id,
    required this.from,
    required this.subject,
    required this.snippet,
  });
}

class WorkspaceCalendarEvent {
  final String id;
  final String summary;
  final String start;
  final String htmlLink;

  const WorkspaceCalendarEvent({
    required this.id,
    required this.summary,
    required this.start,
    required this.htmlLink,
  });
}

/// Connects NOVA to Google Workspace (Gmail, Drive, Sheets, Docs, Slides,
/// Calendar, and Apps Script) via Google OAuth 2.0 or a manual OAuth token.
class GoogleWorkspaceService {
  GoogleWorkspaceService._();
  static final GoogleWorkspaceService instance = GoogleWorkspaceService._();

  static const _manualTokenKey = 'nova_google_manual_token';
  static const _manualEmailKey = 'nova_google_manual_email';

  static const List<String> workspaceScopes = [
    'email',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.compose',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/documents',
    'https://www.googleapis.com/auth/presentations',
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/script.projects',
  ];

  final GoogleSignIn _googleSignIn = GoogleSignIn(scopes: workspaceScopes);

  GoogleSignInAccount? _currentUser;
  String? _manualToken;
  String? _manualEmail;

  String? get connectedEmail => _currentUser?.email ?? _manualEmail;
  bool get isConnected => _currentUser != null || (_manualToken?.isNotEmpty == true);

  Future<void> restoreSession() async {
    final prefs = await SharedPreferences.getInstance();
    _manualToken = prefs.getString(_manualTokenKey);
    _manualEmail = prefs.getString(_manualEmailKey);
    try {
      _currentUser = await _googleSignIn.signInSilently();
    } catch (_) {}
  }

  Future<String> signInWithGoogle() async {
    final account = await _googleSignIn.signIn();
    if (account == null) {
      throw Exception('Google Sign-In was cancelled.');
    }
    _currentUser = account;
    final auth = await account.authentication;
    if (auth.accessToken == null || auth.accessToken!.isEmpty) {
      throw Exception('No OAuth access token returned by Google Sign-In.');
    }
    return account.email;
  }

  Future<void> setManualAccessToken(String token, {String email = 'OAuth Token'}) async {
    final clean = token.trim();
    if (clean.isEmpty) throw Exception('Access token cannot be empty.');
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_manualTokenKey, clean);
    await prefs.setString(_manualEmailKey, email);
    _manualToken = clean;
    _manualEmail = email;
  }

  Future<void> signOut() async {
    try {
      await _googleSignIn.signOut();
    } catch (_) {}
    _currentUser = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_manualTokenKey);
    await prefs.remove(_manualEmailKey);
    _manualToken = null;
    _manualEmail = null;
  }

  Future<Map<String, String>> _authHeaders() async {
    if (_currentUser != null) {
      final auth = await _currentUser!.authentication;
      if (auth.accessToken != null && auth.accessToken!.isNotEmpty) {
        return {
          'Authorization': 'Bearer ${auth.accessToken}',
          'Content-Type': 'application/json',
        };
      }
    }
    if (_manualToken != null && _manualToken!.isNotEmpty) {
      return {
        'Authorization': 'Bearer $_manualToken',
        'Content-Type': 'application/json',
      };
    }
    throw Exception('Connect your Google account or OAuth token first.');
  }

  Future<String> generateWithAi(String systemPrompt, String userPrompt) async {
    final s = SettingsService.instance;
    if (s.apiKey.trim().isEmpty) {
      throw Exception('Add an AI API key in Nova Settings to use AI drafting.');
    }
    final url = '${s.baseUrl.replaceAll(RegExp(r'/+$'), '')}/chat/completions';
    final res = await http
        .post(
          Uri.parse(url),
          headers: {
            'Authorization': 'Bearer ${s.apiKey}',
            'Content-Type': 'application/json',
          },
          body: jsonEncode({
            'model': s.model,
            'temperature': 0.3,
            'messages': [
              {'role': 'system', 'content': systemPrompt},
              {'role': 'user', 'content': userPrompt},
            ],
          }),
        )
        .timeout(const Duration(seconds: 45));
    if (res.statusCode != 200) {
      throw Exception('AI error (${res.statusCode}): ${res.body}');
    }
    final j = jsonDecode(res.body) as Map<String, dynamic>;
    final choices = j['choices'] as List<dynamic>? ?? [];
    if (choices.isEmpty) throw Exception('Empty AI response.');
    return ((choices.first as Map<String, dynamic>)['message']
            as Map<String, dynamic>)['content']
        .toString();
  }

  // ------------------------------------------------------------------
  // 1. Gmail (Read, Draft, Send with Approval)
  // ------------------------------------------------------------------

  Future<List<WorkspaceEmailSummary>> listRecentMessages({int max = 8}) async {
    final h = await _authHeaders();
    final listRes = await http
        .get(
          Uri.parse(
            'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=$max',
          ),
          headers: h,
        )
        .timeout(const Duration(seconds: 15));
    if (listRes.statusCode != 200) {
      throw Exception('Gmail list failed (${listRes.statusCode}): ${listRes.body}');
    }
    final listJson = jsonDecode(listRes.body) as Map<String, dynamic>;
    final msgs = listJson['messages'] as List<dynamic>? ?? [];
    final out = <WorkspaceEmailSummary>[];
    for (final m in msgs.take(max)) {
      final id = (m as Map<String, dynamic>)['id'].toString();
      final msgRes = await http
          .get(
            Uri.parse(
              'https://gmail.googleapis.com/gmail/v1/users/me/messages/$id?format=metadata&metadataHeaders=From&metadataHeaders=Subject',
            ),
            headers: h,
          )
          .timeout(const Duration(seconds: 10));
      if (msgRes.statusCode != 200) continue;
      final mj = jsonDecode(msgRes.body) as Map<String, dynamic>;
      final headers = ((mj['payload'] as Map<String, dynamic>?)?['headers']
              as List<dynamic>? ??
          []);
      String from = '';
      String subject = '(No subject)';
      for (final hd in headers) {
        final hm = hd as Map<String, dynamic>;
        if (hm['name'] == 'From') from = (hm['value'] ?? '').toString();
        if (hm['name'] == 'Subject') subject = (hm['value'] ?? '').toString();
      }
      out.add(
        WorkspaceEmailSummary(
          id: id,
          from: from,
          subject: subject,
          snippet: (mj['snippet'] ?? '').toString(),
        ),
      );
    }
    return out;
  }

  String _encodeRawEmail(String to, String subject, String body) {
    final mime = 'To: $to\r\n'
        'Subject: $subject\r\n'
        'Content-Type: text/plain; charset="UTF-8"\r\n\r\n'
        '$body';
    return base64UrlEncode(utf8.encode(mime)).replaceAll('=', '');
  }

  Future<String> createGmailDraft({
    required String to,
    required String subject,
    required String body,
  }) async {
    final h = await _authHeaders();
    final res = await http
        .post(
          Uri.parse('https://gmail.googleapis.com/gmail/v1/users/me/drafts'),
          headers: h,
          body: jsonEncode({
            'message': {'raw': _encodeRawEmail(to, subject, body)},
          }),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200 && res.statusCode != 201) {
      throw Exception('Draft failed (${res.statusCode}): ${res.body}');
    }
    final j = jsonDecode(res.body) as Map<String, dynamic>;
    return (j['id'] ?? '').toString();
  }

  Future<String> sendGmail({
    required String to,
    required String subject,
    required String body,
  }) async {
    final h = await _authHeaders();
    final res = await http
        .post(
          Uri.parse(
            'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
          ),
          headers: h,
          body: jsonEncode({'raw': _encodeRawEmail(to, subject, body)}),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200 && res.statusCode != 201) {
      throw Exception('Send failed (${res.statusCode}): ${res.body}');
    }
    final j = jsonDecode(res.body) as Map<String, dynamic>;
    return (j['id'] ?? '').toString();
  }

  // ------------------------------------------------------------------
  // 2. Google Drive (Search & Organize)
  // ------------------------------------------------------------------

  Future<List<WorkspaceDriveFile>> searchDriveFiles(String query) async {
    final h = await _authHeaders();
    final q = query.trim().isEmpty
        ? 'trashed = false'
        : "name contains '${query.trim().replaceAll("'", "\\'")}' and trashed = false";
    final uri = Uri.https('www.googleapis.com', '/drive/v3/files', {
      'q': q,
      'pageSize': '15',
      'fields': 'files(id,name,mimeType,webViewLink)',
      'orderBy': 'modifiedTime desc',
    });
    final res = await http.get(uri, headers: h).timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('Drive search failed (${res.statusCode}): ${res.body}');
    }
    final j = jsonDecode(res.body) as Map<String, dynamic>;
    final files = j['files'] as List<dynamic>? ?? [];
    return files.map((f) {
      final m = f as Map<String, dynamic>;
      return WorkspaceDriveFile(
        id: (m['id'] ?? '').toString(),
        name: (m['name'] ?? '').toString(),
        mimeType: (m['mimeType'] ?? '').toString(),
        webViewLink: (m['webViewLink'] ?? '').toString(),
      );
    }).toList();
  }

  Future<String> createDriveFolder(String folderName) async {
    final h = await _authHeaders();
    final res = await http
        .post(
          Uri.parse('https://www.googleapis.com/drive/v3/files'),
          headers: h,
          body: jsonEncode({
            'name': folderName,
            'mimeType': 'application/vnd.google-apps.folder',
          }),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200 && res.statusCode != 201) {
      throw Exception('Folder create failed (${res.statusCode}): ${res.body}');
    }
    final j = jsonDecode(res.body) as Map<String, dynamic>;
    return (j['id'] ?? '').toString();
  }

  Future<void> moveDriveFile(String fileId, String targetFolderId) async {
    final h = await _authHeaders();
    final metaRes = await http
        .get(
          Uri.parse(
            'https://www.googleapis.com/drive/v3/files/$fileId?fields=parents',
          ),
          headers: h,
        )
        .timeout(const Duration(seconds: 10));
    if (metaRes.statusCode != 200) {
      throw Exception('Failed to read file parents (${metaRes.statusCode})');
    }
    final parents =
        ((jsonDecode(metaRes.body) as Map<String, dynamic>)['parents']
                as List<dynamic>? ??
            [])
            .join(',');
    final uri = Uri.https('www.googleapis.com', '/drive/v3/files/$fileId', {
      'addParents': targetFolderId,
      if (parents.isNotEmpty) 'removeParents': parents,
      'fields': 'id,parents',
    });
    final res = await http.patch(uri, headers: h).timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('Move failed (${res.statusCode}): ${res.body}');
    }
  }

  // ------------------------------------------------------------------
  // 3. Google Sheets (Create, Read, Append)
  // ------------------------------------------------------------------

  Future<({String id, String url})> createSpreadsheet(String title) async {
    final h = await _authHeaders();
    final res = await http
        .post(
          Uri.parse('https://sheets.googleapis.com/v4/spreadsheets'),
          headers: h,
          body: jsonEncode({
            'properties': {'title': title},
          }),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('Sheet create failed (${res.statusCode}): ${res.body}');
    }
    final j = jsonDecode(res.body) as Map<String, dynamic>;
    return (
      id: (j['spreadsheetId'] ?? '').toString(),
      url: (j['spreadsheetUrl'] ?? '').toString(),
    );
  }

  Future<List<List<dynamic>>> readSheetRange(
    String spreadsheetId,
    String range,
  ) async {
    final h = await _authHeaders();
    final res = await http
        .get(
          Uri.parse(
            'https://sheets.googleapis.com/v4/spreadsheets/$spreadsheetId/values/${Uri.encodeComponent(range)}',
          ),
          headers: h,
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('Sheet read failed (${res.statusCode}): ${res.body}');
    }
    final j = jsonDecode(res.body) as Map<String, dynamic>;
    final values = j['values'] as List<dynamic>? ?? [];
    return values.map((r) => List<dynamic>.from(r as List<dynamic>)).toList();
  }

  Future<void> appendSheetRow(
    String spreadsheetId,
    String range,
    List<dynamic> rowValues,
  ) async {
    final h = await _authHeaders();
    final res = await http
        .post(
          Uri.parse(
            'https://sheets.googleapis.com/v4/spreadsheets/$spreadsheetId/values/${Uri.encodeComponent(range)}:append?valueInputOption=USER_ENTERED',
          ),
          headers: h,
          body: jsonEncode({
            'values': [rowValues],
          }),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('Sheet append failed (${res.statusCode}): ${res.body}');
    }
  }

  // ------------------------------------------------------------------
  // 4. Google Docs (Create, Write & Format)
  // ------------------------------------------------------------------

  Future<({String id, String url})> createAndWriteDoc({
    required String title,
    required String heading,
    required String body,
  }) async {
    final h = await _authHeaders();
    final createRes = await http
        .post(
          Uri.parse('https://docs.googleapis.com/v1/documents'),
          headers: h,
          body: jsonEncode({'title': title}),
        )
        .timeout(const Duration(seconds: 15));
    if (createRes.statusCode != 200) {
      throw Exception('Doc create failed (${createRes.statusCode}): ${createRes.body}');
    }
    final docId = (jsonDecode(createRes.body) as Map<String, dynamic>)['documentId']
        .toString();
    final fullText = '$heading\n\n$body\n';
    final headingEnd = 1 + heading.length;
    await http
        .post(
          Uri.parse('https://docs.googleapis.com/v1/documents/$docId:batchUpdate'),
          headers: h,
          body: jsonEncode({
            'requests': [
              {
                'insertText': {
                  'location': {'index': 1},
                  'text': fullText,
                },
              },
              {
                'updateParagraphStyle': {
                  'range': {'startIndex': 1, 'endIndex': headingEnd},
                  'paragraphStyle': {'namedStyleType': 'HEADING_1'},
                  'fields': 'namedStyleType',
                },
              },
            ],
          }),
        )
        .timeout(const Duration(seconds: 15));
    return (
      id: docId,
      url: 'https://docs.google.com/document/d/$docId/edit',
    );
  }

  // ------------------------------------------------------------------
  // 5. Google Slides (Create Presentation)
  // ------------------------------------------------------------------

  Future<({String id, String url})> createPresentationWithSlide({
    required String title,
    required String slideTitle,
    required String slideBody,
  }) async {
    final h = await _authHeaders();
    final createRes = await http
        .post(
          Uri.parse('https://slides.googleapis.com/v1/presentations'),
          headers: h,
          body: jsonEncode({'title': title}),
        )
        .timeout(const Duration(seconds: 15));
    if (createRes.statusCode != 200) {
      throw Exception('Slides create failed (${createRes.statusCode}): ${createRes.body}');
    }
    final deck = jsonDecode(createRes.body) as Map<String, dynamic>;
    final presId = deck['presentationId'].toString();
    final slideId = 'nova_slide_1';
    final titleBoxId = 'nova_title_1';
    final bodyBoxId = 'nova_body_1';

    await http
        .post(
          Uri.parse(
            'https://slides.googleapis.com/v1/presentations/$presId:batchUpdate',
          ),
          headers: h,
          body: jsonEncode({
            'requests': [
              {
                'createSlide': {
                  'objectId': slideId,
                  'slideLayoutReference': {'predefinedLayout': 'TITLE_AND_BODY'},
                  'placeholderIdMappings': [
                    {
                      'layoutPlaceholder': {'type': 'TITLE', 'index': 0},
                      'objectId': titleBoxId,
                    },
                    {
                      'layoutPlaceholder': {'type': 'BODY', 'index': 0},
                      'objectId': bodyBoxId,
                    },
                  ],
                },
              },
              {
                'insertText': {'objectId': titleBoxId, 'text': slideTitle},
              },
              {
                'insertText': {'objectId': bodyBoxId, 'text': slideBody},
              },
            ],
          }),
        )
        .timeout(const Duration(seconds: 15));
    return (
      id: presId,
      url: 'https://docs.google.com/presentation/d/$presId/edit',
    );
  }

  // ------------------------------------------------------------------
  // 6. Google Calendar (List & Create Events)
  // ------------------------------------------------------------------

  Future<List<WorkspaceCalendarEvent>> listUpcomingEvents({int max = 10}) async {
    final h = await _authHeaders();
    final uri = Uri.https('www.googleapis.com', '/calendar/v3/calendars/primary/events', {
      'timeMin': DateTime.now().toUtc().toIso8601String(),
      'maxResults': '$max',
      'singleEvents': 'true',
      'orderBy': 'startTime',
    });
    final res = await http.get(uri, headers: h).timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('Calendar list failed (${res.statusCode}): ${res.body}');
    }
    final j = jsonDecode(res.body) as Map<String, dynamic>;
    final items = j['items'] as List<dynamic>? ?? [];
    return items.map((e) {
      final m = e as Map<String, dynamic>;
      final startMap = m['start'] as Map<String, dynamic>? ?? {};
      final start = (startMap['dateTime'] ?? startMap['date'] ?? '').toString();
      return WorkspaceCalendarEvent(
        id: (m['id'] ?? '').toString(),
        summary: (m['summary'] ?? '(Untitled)').toString(),
        start: start,
        htmlLink: (m['htmlLink'] ?? '').toString(),
      );
    }).toList();
  }

  Future<String> createCalendarEvent({
    required String summary,
    required DateTime start,
    required int durationMinutes,
    String description = '',
  }) async {
    final h = await _authHeaders();
    final end = start.add(Duration(minutes: durationMinutes));
    final res = await http
        .post(
          Uri.parse(
            'https://www.googleapis.com/calendar/v3/calendars/primary/events',
          ),
          headers: h,
          body: jsonEncode({
            'summary': summary,
            'description': description,
            'start': {'dateTime': start.toUtc().toIso8601String()},
            'end': {'dateTime': end.toUtc().toIso8601String()},
          }),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200 && res.statusCode != 201) {
      throw Exception('Event create failed (${res.statusCode}): ${res.body}');
    }
    final j = jsonDecode(res.body) as Map<String, dynamic>;
    return (j['htmlLink'] ?? '').toString();
  }

  // ------------------------------------------------------------------
  // 7. Google Apps Script (Create, Update, Run)
  // ------------------------------------------------------------------

  Future<String> createAndUpdateAppsScript({
    required String title,
    required String codeGs,
  }) async {
    final h = await _authHeaders();
    final createRes = await http
        .post(
          Uri.parse('https://script.googleapis.com/v1/projects'),
          headers: h,
          body: jsonEncode({'title': title}),
        )
        .timeout(const Duration(seconds: 15));
    if (createRes.statusCode != 200) {
      throw Exception('Apps Script create failed (${createRes.statusCode}): ${createRes.body}');
    }
    final scriptId = (jsonDecode(createRes.body) as Map<String, dynamic>)['scriptId']
        .toString();

    final updateRes = await http
        .put(
          Uri.parse('https://script.googleapis.com/v1/projects/$scriptId/content'),
          headers: h,
          body: jsonEncode({
            'files': [
              {
                'name': 'appsscript',
                'type': 'JSON',
                'source': jsonEncode({
                  'timeZone': 'Asia/Kolkata',
                  'exceptionLogging': 'STACKDRIVER',
                }),
              },
              {
                'name': 'Code',
                'type': 'SERVER_JS',
                'source': codeGs,
              },
            ],
          }),
        )
        .timeout(const Duration(seconds: 15));
    if (updateRes.statusCode != 200) {
      throw Exception('Apps Script update failed (${updateRes.statusCode}): ${updateRes.body}');
    }
    return scriptId;
  }

  Future<String> runAppsScriptFunction(String scriptId, String functionName) async {
    final h = await _authHeaders();
    final res = await http
        .post(
          Uri.parse('https://script.googleapis.com/v1/scripts/$scriptId:run'),
          headers: h,
          body: jsonEncode({'function': functionName, 'devMode': true}),
        )
        .timeout(const Duration(seconds: 25));
    if (res.statusCode != 200) {
      throw Exception('Apps Script run failed (${res.statusCode}): ${res.body}');
    }
    return res.body;
  }
}
