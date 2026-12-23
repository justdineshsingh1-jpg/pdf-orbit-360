import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/google_workspace_service.dart';

/// Google Workspace Hub:
/// Gmail (read, draft, send with approval), Drive (search/organize),
/// Sheets (create/read/append), Docs, Slides, Calendar, and Apps Script.
class GoogleWorkspaceScreen extends StatefulWidget {
  const GoogleWorkspaceScreen({super.key});

  @override
  State<GoogleWorkspaceScreen> createState() => _GoogleWorkspaceScreenState();
}

class _GoogleWorkspaceScreenState extends State<GoogleWorkspaceScreen>
    with SingleTickerProviderStateMixin {
  final _svc = GoogleWorkspaceService.instance;
  late final TabController _tabs;

  final _tokenCtrl = TextEditingController();
  final _toCtrl = TextEditingController();
  final _subjCtrl = TextEditingController();
  final _mailBodyCtrl = TextEditingController();
  final _driveQueryCtrl = TextEditingController();
  final _folderCtrl = TextEditingController(text: 'NOVA Workspace');
  final _sheetTitleCtrl = TextEditingController(text: 'NOVA Report Sheet');
  final _sheetIdCtrl = TextEditingController();
  final _sheetRangeCtrl = TextEditingController(text: 'Sheet1!A1:D10');
  final _sheetRowCtrl = TextEditingController(text: 'Date,Metric,Value');
  final _docTitleCtrl = TextEditingController(text: 'NOVA Brief');
  final _docBodyCtrl = TextEditingController();
  final _slideTitleCtrl = TextEditingController(text: 'NOVA Deck');
  final _slideBodyCtrl = TextEditingController();
  final _calTitleCtrl = TextEditingController(text: 'NOVA Sync');
  final _scriptTitleCtrl = TextEditingController(text: 'NOVA Automation');
  final _scriptCodeCtrl = TextEditingController(
    text: 'function myFunction() {\n  return "Hello from NOVA Apps Script";\n}',
  );
  final _scriptIdCtrl = TextEditingController();
  final _scriptFnCtrl = TextEditingController(text: 'myFunction');

  bool _busy = false;
  String _status = 'Sign in with Google or paste an OAuth token to connect.';
  List<WorkspaceEmailSummary> _emails = [];
  List<WorkspaceDriveFile> _driveFiles = [];
  List<WorkspaceCalendarEvent> _events = [];
  String _sheetPreview = '';

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 5, vsync: this);
    _restore();
  }

  Future<void> _restore() async {
    await _svc.restoreSession();
    if (mounted) {
      setState(() {
        if (_svc.isConnected) {
          _status = 'Connected as ${_svc.connectedEmail}';
        }
      });
    }
  }

  Future<void> _run(Future<void> Function() task) async {
    setState(() => _busy = true);
    try {
      await task();
    } catch (e) {
      if (mounted) setState(() => _status = 'Error: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _approveAndSendGmail() async {
    final to = _toCtrl.text.trim();
    final subj = _subjCtrl.text.trim();
    final body = _mailBodyCtrl.text.trim();
    if (to.isEmpty || subj.isEmpty) {
      setState(() => _status = 'Enter recipient email and subject.');
      return;
    }
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Approve Email Send'),
        content: Text('Send email to $to?\n\nSubject: $subj\n\n$body'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Approve & Send'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    await _run(() async {
      final id = await _svc.sendGmail(to: to, subject: subj, body: body);
      setState(() => _status = 'Email sent! Message ID: $id');
    });
  }

  @override
  void dispose() {
    _tabs.dispose();
    _tokenCtrl.dispose();
    _toCtrl.dispose();
    _subjCtrl.dispose();
    _mailBodyCtrl.dispose();
    _driveQueryCtrl.dispose();
    _folderCtrl.dispose();
    _sheetTitleCtrl.dispose();
    _sheetIdCtrl.dispose();
    _sheetRangeCtrl.dispose();
    _sheetRowCtrl.dispose();
    _docTitleCtrl.dispose();
    _docBodyCtrl.dispose();
    _slideTitleCtrl.dispose();
    _slideBodyCtrl.dispose();
    _calTitleCtrl.dispose();
    _scriptTitleCtrl.dispose();
    _scriptCodeCtrl.dispose();
    _scriptIdCtrl.dispose();
    _scriptFnCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF02060C),
      appBar: AppBar(
        backgroundColor: const Color(0xFF070D18),
        foregroundColor: const Color(0xFF38BDF8),
        title: const Text('Google Workspace Hub'),
        actions: [
          if (_svc.isConnected)
            IconButton(
              tooltip: 'Disconnect Google',
              icon: const Icon(Icons.logout_rounded),
              onPressed: () => _run(() async {
                await _svc.signOut();
                setState(() {
                  _emails = [];
                  _driveFiles = [];
                  _events = [];
                  _status = 'Signed out of Google Workspace.';
                });
              }),
            ),
        ],
        bottom: TabBar(
          controller: _tabs,
          isScrollable: true,
          labelColor: const Color(0xFF38BDF8),
          unselectedLabelColor: Colors.white60,
          indicatorColor: const Color(0xFF38BDF8),
          tabs: const [
            Tab(text: 'Gmail'),
            Tab(text: 'Drive'),
            Tab(text: 'Sheets'),
            Tab(text: 'Docs & Slides'),
            Tab(text: 'Calendar & Script'),
          ],
        ),
      ),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            margin: const EdgeInsets.fromLTRB(12, 10, 12, 6),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: const Color(0xFF0B1220),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFF1E3A5F)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    if (_busy)
                      const Padding(
                        padding: EdgeInsets.only(right: 8),
                        child: SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Color(0xFF38BDF8),
                          ),
                        ),
                      ),
                    Expanded(
                      child: Text(
                        _status,
                        style: const TextStyle(
                          color: Color(0xFFE6F1FF),
                          fontSize: 12,
                        ),
                      ),
                    ),
                  ],
                ),
                if (!_svc.isConnected) ...[
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: _busy
                              ? null
                              : () => _run(() async {
                                    final email = await _svc.signInWithGoogle();
                                    setState(() => _status = 'Connected as $email');
                                  }),
                          icon: const Icon(Icons.login_rounded, size: 16),
                          label: const Text('Google Sign-In'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _tokenCtrl,
                          obscureText: true,
                          decoration: const InputDecoration(
                            isDense: true,
                            labelText: 'Or paste OAuth Access Token (ya29...)',
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton(
                        onPressed: _busy
                            ? null
                            : () => _run(() async {
                                  await _svc.setManualAccessToken(_tokenCtrl.text);
                                  setState(
                                    () => _status = 'Connected via manual OAuth token.',
                                  );
                                }),
                        child: const Text('Use'),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          Expanded(
            child: TabBarView(
              controller: _tabs,
              children: [
                _buildGmailTab(),
                _buildDriveTab(),
                _buildSheetsTab(),
                _buildDocsSlidesTab(),
                _buildCalendarScriptTab(),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildGmailTab() {
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        OutlinedButton.icon(
          onPressed: _busy
              ? null
              : () => _run(() async {
                    final list = await _svc.listRecentMessages();
                    setState(() {
                      _emails = list;
                      _status = 'Loaded ${list.length} recent emails.';
                    });
                  }),
          icon: const Icon(Icons.inbox_rounded),
          label: const Text('Load Recent Inbox'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _toCtrl,
          decoration: const InputDecoration(labelText: 'To (email)'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _subjCtrl,
          decoration: const InputDecoration(labelText: 'Subject'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _mailBodyCtrl,
          maxLines: 4,
          decoration: const InputDecoration(labelText: 'Email Body or AI prompt'),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            OutlinedButton.icon(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        final draft = await _svc.generateWithAi(
                          'Write a clear, professional email body for the given subject and notes.',
                          'Subject: ${_subjCtrl.text}\nNotes: ${_mailBodyCtrl.text}',
                        );
                        setState(() {
                          _mailBodyCtrl.text = draft.trim();
                          _status = 'AI drafted email body.';
                        });
                      }),
              icon: const Icon(Icons.auto_awesome),
              label: const Text('AI Draft'),
            ),
            OutlinedButton.icon(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        final id = await _svc.createGmailDraft(
                          to: _toCtrl.text.trim(),
                          subject: _subjCtrl.text.trim(),
                          body: _mailBodyCtrl.text.trim(),
                        );
                        setState(() => _status = 'Saved Gmail Draft ($id).');
                      }),
              icon: const Icon(Icons.save_outlined),
              label: const Text('Save Draft'),
            ),
            FilledButton.icon(
              onPressed: _busy ? null : _approveAndSendGmail,
              icon: const Icon(Icons.send_rounded),
              label: const Text('Send (Approval)'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        ..._emails.map(
          (m) => Card(
            child: ListTile(
              title: Text(m.subject, maxLines: 1, overflow: TextOverflow.ellipsis),
              subtitle: Text('${m.from}\n${m.snippet}', maxLines: 2, overflow: TextOverflow.ellipsis),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildDriveTab() {
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _driveQueryCtrl,
                decoration: const InputDecoration(labelText: 'Search Google Drive files'),
              ),
            ),
            const SizedBox(width: 8),
            FilledButton(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        final files = await _svc.searchDriveFiles(_driveQueryCtrl.text);
                        setState(() {
                          _driveFiles = files;
                          _status = 'Found ${files.length} Drive files.';
                        });
                      }),
              child: const Text('Search'),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _folderCtrl,
                decoration: const InputDecoration(labelText: 'New Folder Name'),
              ),
            ),
            const SizedBox(width: 8),
            OutlinedButton(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        final id = await _svc.createDriveFolder(_folderCtrl.text.trim());
                        setState(() => _status = 'Created Drive folder (ID: $id).');
                      }),
              child: const Text('New Folder'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        ..._driveFiles.map(
          (f) => ListTile(
            dense: true,
            title: Text(f.name, maxLines: 1, overflow: TextOverflow.ellipsis),
            subtitle: Text('${f.mimeType}\nID: ${f.id}'),
            trailing: f.webViewLink.isNotEmpty
                ? IconButton(
                    icon: const Icon(Icons.open_in_new),
                    onPressed: () => launchUrl(
                      Uri.parse(f.webViewLink),
                      mode: LaunchMode.externalApplication,
                    ),
                  )
                : null,
          ),
        ),
      ],
    );
  }

  Widget _buildSheetsTab() {
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _sheetTitleCtrl,
                decoration: const InputDecoration(labelText: 'New Spreadsheet Title'),
              ),
            ),
            const SizedBox(width: 8),
            FilledButton(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        final res = await _svc.createSpreadsheet(_sheetTitleCtrl.text.trim());
                        _sheetIdCtrl.text = res.id;
                        setState(() => _status = 'Created Sheet (${res.id}).');
                      }),
              child: const Text('Create'),
            ),
          ],
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _sheetIdCtrl,
          decoration: const InputDecoration(labelText: 'Spreadsheet ID'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _sheetRangeCtrl,
          decoration: const InputDecoration(labelText: 'Range (e.g. Sheet1!A1:D10)'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _sheetRowCtrl,
          decoration: const InputDecoration(labelText: 'Row values (comma-separated)'),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [
            OutlinedButton(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        final rows = await _svc.readSheetRange(
                          _sheetIdCtrl.text.trim(),
                          _sheetRangeCtrl.text.trim(),
                        );
                        setState(() {
                          _sheetPreview = rows.map((r) => r.join(' | ')).join('\n');
                          _status = 'Read ${rows.length} rows.';
                        });
                      }),
              child: const Text('Read Range'),
            ),
            FilledButton(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        final row = _sheetRowCtrl.text
                            .split(',')
                            .map((e) => e.trim())
                            .toList();
                        await _svc.appendSheetRow(
                          _sheetIdCtrl.text.trim(),
                          _sheetRangeCtrl.text.trim(),
                          row,
                        );
                        setState(() => _status = 'Appended row to Sheet.');
                      }),
              child: const Text('Append Row'),
            ),
          ],
        ),
        if (_sheetPreview.isNotEmpty) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: const Color(0xFF0B1220),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              _sheetPreview,
              style: const TextStyle(fontFamily: 'monospace', fontSize: 12),
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildDocsSlidesTab() {
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        const Text('GOOGLE DOCS', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF38BDF8))),
        const SizedBox(height: 6),
        TextField(
          controller: _docTitleCtrl,
          decoration: const InputDecoration(labelText: 'Document Title'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _docBodyCtrl,
          maxLines: 3,
          decoration: const InputDecoration(labelText: 'Content or topic'),
        ),
        const SizedBox(height: 8),
        FilledButton.icon(
          onPressed: _busy
              ? null
              : () => _run(() async {
                    final doc = await _svc.createAndWriteDoc(
                      title: _docTitleCtrl.text.trim(),
                      heading: _docTitleCtrl.text.trim(),
                      body: _docBodyCtrl.text.trim().isEmpty
                          ? 'Generated by NOVA Workspace.'
                          : _docBodyCtrl.text.trim(),
                    );
                    setState(() => _status = 'Created Google Doc.');
                    await launchUrl(Uri.parse(doc.url), mode: LaunchMode.externalApplication);
                  }),
          icon: const Icon(Icons.description_outlined),
          label: const Text('Create & Format Google Doc'),
        ),
        const Divider(height: 28),
        const Text('GOOGLE SLIDES', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF38BDF8))),
        const SizedBox(height: 6),
        TextField(
          controller: _slideTitleCtrl,
          decoration: const InputDecoration(labelText: 'Presentation & Slide Title'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _slideBodyCtrl,
          maxLines: 3,
          decoration: const InputDecoration(labelText: 'Slide Bullet Points'),
        ),
        const SizedBox(height: 8),
        FilledButton.icon(
          onPressed: _busy
              ? null
              : () => _run(() async {
                    final deck = await _svc.createPresentationWithSlide(
                      title: _slideTitleCtrl.text.trim(),
                      slideTitle: _slideTitleCtrl.text.trim(),
                      slideBody: _slideBodyCtrl.text.trim().isEmpty
                          ? '• Created by NOVA Workspace'
                          : _slideBodyCtrl.text.trim(),
                    );
                    setState(() => _status = 'Created Google Slides presentation.');
                    await launchUrl(Uri.parse(deck.url), mode: LaunchMode.externalApplication);
                  }),
          icon: const Icon(Icons.slideshow_outlined),
          label: const Text('Create Google Slides Deck'),
        ),
      ],
    );
  }

  Widget _buildCalendarScriptTab() {
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        const Text('GOOGLE CALENDAR', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF38BDF8))),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _calTitleCtrl,
                decoration: const InputDecoration(labelText: 'Event Title (1 hr from now)'),
              ),
            ),
            const SizedBox(width: 8),
            FilledButton(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        await _svc.createCalendarEvent(
                          summary: _calTitleCtrl.text.trim(),
                          start: DateTime.now().add(const Duration(hours: 1)),
                          durationMinutes: 30,
                          description: 'Scheduled by NOVA',
                        );
                        setState(() => _status = 'Created 30-min Calendar event.');
                      }),
              child: const Text('Schedule'),
            ),
          ],
        ),
        const SizedBox(height: 8),
        OutlinedButton(
          onPressed: _busy
              ? null
              : () => _run(() async {
                    final list = await _svc.listUpcomingEvents();
                    setState(() {
                      _events = list;
                      _status = 'Loaded ${list.length} upcoming events.';
                    });
                  }),
          child: const Text('Load Upcoming Events'),
        ),
        ..._events.map(
          (e) => ListTile(dense: true, title: Text(e.summary), subtitle: Text(e.start)),
        ),
        const Divider(height: 28),
        const Text('GOOGLE APPS SCRIPT', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF38BDF8))),
        const SizedBox(height: 6),
        TextField(
          controller: _scriptTitleCtrl,
          decoration: const InputDecoration(labelText: 'Apps Script Project Title'),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _scriptCodeCtrl,
          maxLines: 5,
          style: const TextStyle(fontFamily: 'monospace', fontSize: 12),
          decoration: const InputDecoration(labelText: 'Code.gs'),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            FilledButton(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        final id = await _svc.createAndUpdateAppsScript(
                          title: _scriptTitleCtrl.text.trim(),
                          codeGs: _scriptCodeCtrl.text,
                        );
                        _scriptIdCtrl.text = id;
                        setState(() => _status = 'Apps Script saved (ID: $id).');
                      }),
              child: const Text('Create & Save Script'),
            ),
            OutlinedButton(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        final out = await _svc.runAppsScriptFunction(
                          _scriptIdCtrl.text.trim(),
                          _scriptFnCtrl.text.trim(),
                        );
                        setState(() => _status = 'Script output: $out');
                      }),
              child: const Text('Run Function'),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _scriptIdCtrl,
                decoration: const InputDecoration(labelText: 'Script ID'),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: TextField(
                controller: _scriptFnCtrl,
                decoration: const InputDecoration(labelText: 'Function name'),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
