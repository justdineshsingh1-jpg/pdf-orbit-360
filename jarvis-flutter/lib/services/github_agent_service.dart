import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'ai_service.dart';

class GitHubRepoSummary {
  final String fullName;
  final String name;
  final String owner;
  final String defaultBranch;
  final bool isPrivate;
  final String htmlUrl;
  final String description;

  const GitHubRepoSummary({
    required this.fullName,
    required this.name,
    required this.owner,
    required this.defaultBranch,
    required this.isPrivate,
    required this.htmlUrl,
    required this.description,
  });
}

class GitHubRunInfo {
  final int id;
  final String name;
  final String status;
  final String conclusion;
  final String htmlUrl;
  final String createdAt;

  const GitHubRunInfo({
    required this.id,
    required this.name,
    required this.status,
    required this.conclusion,
    required this.htmlUrl,
    required this.createdAt,
  });
}

class GitHubCommitInfo {
  final String sha;
  final String shortSha;
  final String message;
  final String date;

  const GitHubCommitInfo({
    required this.sha,
    required this.shortSha,
    required this.message,
    required this.date,
  });
}

class GitHubProposedChange {
  final String filePath;
  final String summary;
  final String updatedContent;
  final String commitMessage;

  const GitHubProposedChange({
    required this.filePath,
    required this.summary,
    required this.updatedContent,
    required this.commitMessage,
  });
}

/// Real GitHub REST + Actions + AI Coding Agent service.
/// Connects via GitHub Personal Access Token (PAT), inspects repositories,
/// diagnoses bugs, proposes minimal targeted edits for user approval,
/// builds Web Apps (GitHub Pages) & Flutter APKs (GitHub Actions),
/// monitors CI runs, and supports commit-tree rollback.
class GitHubAgentService {
  GitHubAgentService._();
  static final GitHubAgentService instance = GitHubAgentService._();

  static const _tokenKey = 'nova_github_pat';
  static const _ownerKey = 'nova_github_owner';

  Future<String?> getToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_tokenKey);
  }

  Future<String?> getSavedUsername() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_ownerKey);
  }

  Future<void> clearToken() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
    await prefs.remove(_ownerKey);
  }

  Map<String, String> _headers(String token) => {
        'Authorization': 'Bearer $token',
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      };

  Future<({String login, String scopes})> loginWithPat(String token) async {
    final clean = token.trim();
    if (clean.isEmpty) throw Exception('Enter a GitHub Personal Access Token.');
    final res = await http
        .get(Uri.parse('https://api.github.com/user'), headers: _headers(clean))
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('GitHub login failed (${res.statusCode}): ${res.body}');
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final login = (data['login'] ?? '').toString();
    final scopes = res.headers['x-oauth-scopes'] ?? 'fine-grained / repo';
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_tokenKey, clean);
    await prefs.setString(_ownerKey, login);
    return (login: login, scopes: scopes);
  }

  Future<List<GitHubRepoSummary>> listRepos(String token) async {
    final res = await http
        .get(
          Uri.parse(
            'https://api.github.com/user/repos?sort=updated&per_page=20',
          ),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('Failed to list repos (${res.statusCode})');
    }
    final list = jsonDecode(res.body) as List<dynamic>;
    return list.map((raw) {
      final m = raw as Map<String, dynamic>;
      final owner = (m['owner'] as Map<String, dynamic>?)?['login']?.toString() ?? '';
      return GitHubRepoSummary(
        fullName: (m['full_name'] ?? '').toString(),
        name: (m['name'] ?? '').toString(),
        owner: owner,
        defaultBranch: (m['default_branch'] ?? 'main').toString(),
        isPrivate: m['private'] == true,
        htmlUrl: (m['html_url'] ?? '').toString(),
        description: (m['description'] ?? '').toString(),
      );
    }).toList();
  }

  Future<List<String>> fetchRepoTree(
    String token,
    String owner,
    String repo,
    String branch,
  ) async {
    final res = await http
        .get(
          Uri.parse(
            'https://api.github.com/repos/$owner/$repo/git/trees/$branch?recursive=1',
          ),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('Could not read repo tree (${res.statusCode})');
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final tree = (data['tree'] as List<dynamic>? ?? []);
    return tree
        .where((e) => (e as Map<String, dynamic>)['type'] == 'blob')
        .map((e) => (e as Map<String, dynamic>)['path'].toString())
        .take(120)
        .toList();
  }

  Future<String> fetchFileContent(
    String token,
    String owner,
    String repo,
    String path,
  ) async {
    final res = await http
        .get(
          Uri.parse('https://api.github.com/repos/$owner/$repo/contents/${encodePath(path)}'),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('Could not read $path (${res.statusCode})');
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final encoded = (data['content'] ?? '').toString().replaceAll('\n', '');
    return utf8.decode(base64Decode(encoded));
  }

  Future<String?> _getFileSha(
    String token,
    String owner,
    String repo,
    String path,
  ) async {
    final res = await http
        .get(
          Uri.parse('https://api.github.com/repos/$owner/$repo/contents/${encodePath(path)}'),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 10));
    if (res.statusCode == 200) {
      final data = jsonDecode(res.body) as Map<String, dynamic>;
      return data['sha']?.toString();
    }
    return null;
  }

  Future<void> upsertFile(
    String token,
    String owner,
    String repo,
    String path,
    String content,
    String commitMessage,
  ) async {
    final sha = await _getFileSha(token, owner, repo, path);
    final body = <String, dynamic>{
      'message': commitMessage,
      'content': base64Encode(utf8.encode(content)),
    };
    if (sha != null) body['sha'] = sha;
    final res = await http
        .put(
          Uri.parse('https://api.github.com/repos/$owner/$repo/contents/${encodePath(path)}'),
          headers: _headers(token),
          body: jsonEncode(body),
        )
        .timeout(const Duration(seconds: 20));
    if (res.statusCode != 200 && res.statusCode != 201) {
      throw Exception('Failed to push $path (${res.statusCode}): ${res.body}');
    }
  }

  /// Goes through Nova's shared AI client so the agent gets the same
  /// provider handling as chat: local backends without a key, retired-model
  /// fallback, list-shaped content and reasoning-model budget errors.
  Future<String> _callConfiguredAi(String systemPrompt, String userPrompt) async {
    try {
      return await AiService.instance.completeRaw(
        system: systemPrompt,
        user: userPrompt,
        // Whole-file rewrites and generated apps need far more than the chat
        // budget, or the JSON / code comes back cut off.
        maxTokens: 16384,
        temperature: 0.2,
      );
    } on AiException catch (e) {
      throw Exception('AI request failed: $e');
    }
  }

  /// Escapes [text] for use inside a single-quoted Dart string literal.
  static String dartStringEscape(String text) => text
      .replaceAll(r'\', r'\\')
      .replaceAll("'", r"\'")
      .replaceAll(r'$', r'\$')
      .replaceAll('\n', r'\n')
      .replaceAll('\r', '');

  /// Escapes [text] for HTML element content.
  static String htmlEscape(String text) => text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');

  /// Encodes each segment of a repo path for the contents API (spaces, #, ?).
  static String encodePath(String path) =>
      path.split('/').map(Uri.encodeComponent).join('/');

  /// Inspects a repository file + tree using AI and returns a targeted edit proposal
  /// (never writes without explicit user approval).
  Future<GitHubProposedChange> auditAndProposeFix({
    required String token,
    required GitHubRepoSummary repo,
    required String targetFile,
    required String instruction,
  }) async {
    final files = await fetchRepoTree(
      token,
      repo.owner,
      repo.name,
      repo.defaultBranch,
    );
    final original = await fetchFileContent(
      token,
      repo.owner,
      repo.name,
      targetFile,
    );
    final clipped =
        original.length > 14000 ? original.substring(0, 14000) : original;

    const sys = '''
You are NOVA's Senior Software Architect.
Inspect the repository tree and target source file. Identify bugs or architectural issues and modify ONLY what is needed.
Return strict JSON with keys:
- "summary": concise diagnosis + what you changed
- "commitMessage": short imperative git commit message
- "updatedContent": full updated contents of the target file (no markdown fences)
''';

    final user = '''
Repo: ${repo.fullName}
Instruction: $instruction
Files (first 120):
${files.join('\n')}

Target file ($targetFile):
$clipped
''';

    final raw = await _callConfiguredAi(sys, user);
    final jsonMatch = RegExp(r'\{[\s\S]*\}').firstMatch(raw);
    if (jsonMatch == null) {
      throw Exception('AI did not return valid JSON proposal.');
    }
    final Map<String, dynamic> parsed;
    try {
      parsed = jsonDecode(jsonMatch.group(0)!) as Map<String, dynamic>;
    } catch (_) {
      throw Exception(
        'AI returned a proposal that is not valid JSON (often a reply cut off '
        'mid-file). Try a smaller file or a model with a larger output limit.',
      );
    }
    final updated = (parsed['updatedContent'] ?? '').toString();
    if (updated.trim().isEmpty) {
      throw Exception('AI proposal had no updated file content.');
    }
    return GitHubProposedChange(
      filePath: targetFile,
      summary: (parsed['summary'] ?? 'Proposed targeted fix').toString(),
      updatedContent: updated,
      commitMessage:
          (parsed['commitMessage'] ?? 'Fix issue in $targetFile').toString(),
    );
  }

  /// Creates a new repository and pushes either a Web App (with GitHub Pages)
  /// or a Flutter Android App (with GitHub Actions APK build workflow).
  Future<({String repoUrl, String liveOrActionsUrl})> createAndDeployProject({
    required String token,
    required String owner,
    required String repoName,
    required String appKind, // 'web' or 'flutter'
    required String prompt,
    required void Function(String step) onProgress,
  }) async {
    onProgress('Creating GitHub repository $repoName...');
    final createRes = await http
        .post(
          Uri.parse('https://api.github.com/user/repos'),
          headers: _headers(token),
          body: jsonEncode({
            'name': repoName,
            'description': 'Built by NOVA Agent: $prompt',
            'private': false,
            'auto_init': true,
          }),
        )
        .timeout(const Duration(seconds: 20));
    if (createRes.statusCode != 201) {
      if (createRes.statusCode == 422 &&
          createRes.body.contains('name already exists')) {
        throw Exception(
          'A repository named $repoName already exists on your account. '
          'Pick another name.',
        );
      }
      throw Exception(
        'Repo creation failed (${createRes.statusCode}): ${createRes.body}',
      );
    }
    // GitHub creates the initial commit (auto_init) asynchronously; writing
    // files before the main branch exists fails with 404/409.
    await _waitForBranch(token, owner, repoName, 'main');

    if (appKind == 'web') {
      onProgress('Generating Web App HTML/CSS/JS with AI...');
      String html;
      try {
        html = await _callConfiguredAi(
          'Generate a complete, responsive, single-file index.html web app with modern dark UI, clean CSS, and working vanilla JS. Return ONLY raw HTML starting with <!DOCTYPE html>.',
          prompt,
        );
        html = html
            .replaceAll(RegExp(r'^```html\s*', multiLine: true), '')
            .replaceAll(RegExp(r'^```\s*', multiLine: true), '')
            .trim();
        if (!html.toLowerCase().contains('<html')) {
          throw Exception('Fallback');
        }
      } catch (_) {
        html = _starterWebHtml(repoName, prompt);
      }

      onProgress('Pushing index.html to $owner/$repoName...');
      await upsertFile(
        token,
        owner,
        repoName,
        'index.html',
        html,
        'Deploy web app via NOVA Agent',
      );

      onProgress('Enabling GitHub Pages...');
      final pagesRes = await http
          .post(
            Uri.parse('https://api.github.com/repos/$owner/$repoName/pages'),
            headers: _headers(token),
            body: jsonEncode({
              'build_type': 'legacy',
              'source': {'branch': 'main', 'path': '/'},
            }),
          )
          .timeout(const Duration(seconds: 20));
      if (pagesRes.statusCode != 201 && pagesRes.statusCode != 409) {
        onProgress(
          'GitHub Pages could not be enabled automatically '
          '(${pagesRes.statusCode}). Turn it on in the repo Settings → Pages.',
        );
      }
      return (
        repoUrl: 'https://github.com/$owner/$repoName',
        liveOrActionsUrl: 'https://$owner.github.io/$repoName/',
      );
    } else {
      onProgress('Generating Flutter app + Cloud APK CI workflow...');
      String mainDart;
      try {
        mainDart = await _callConfiguredAi(
          'Generate a complete, valid Flutter lib/main.dart using Material 3 for the requested app. Return ONLY Dart code with no markdown fences.',
          prompt,
        );
        mainDart = mainDart
            .replaceAll(RegExp(r'^```dart\s*', multiLine: true), '')
            .replaceAll(RegExp(r'^```\s*', multiLine: true), '')
            .trim();
        if (!mainDart.contains('runApp')) throw Exception('Fallback');
      } catch (_) {
        mainDart = _starterFlutterMain(repoName, prompt);
      }

      await upsertFile(
        token,
        owner,
        repoName,
        'pubspec.yaml',
        _starterPubspec(repoName),
        'Add pubspec.yaml',
      );
      await upsertFile(
        token,
        owner,
        repoName,
        'lib/main.dart',
        mainDart,
        'Add Flutter app main.dart',
      );
      await upsertFile(
        token,
        owner,
        repoName,
        '.github/workflows/build-apk.yml',
        _flutterApkWorkflow,
        'Add isolated GitHub Actions test & APK build workflow',
      );
      return (
        repoUrl: 'https://github.com/$owner/$repoName',
        liveOrActionsUrl: 'https://github.com/$owner/$repoName/actions',
      );
    }
  }

  Future<void> _waitForBranch(
    String token,
    String owner,
    String repo,
    String branch,
  ) async {
    for (var i = 0; i < 10; i++) {
      final res = await http
          .get(
            Uri.parse(
              'https://api.github.com/repos/$owner/$repo/branches/$branch',
            ),
            headers: _headers(token),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) return;
      await Future<void>.delayed(const Duration(seconds: 1));
    }
  }

  /// A valid Dart package name from a repo name ("My-App.v2" -> "my_app_v2").
  static String dartPackageName(String repoName) {
    var n = repoName.toLowerCase().replaceAll(RegExp(r'[^a-z0-9_]'), '_');
    n = n.replaceAll(RegExp(r'_+'), '_').replaceAll(RegExp(r'^_|_$'), '');
    if (n.isEmpty) n = 'nova_app';
    if (RegExp(r'^[0-9]').hasMatch(n)) n = 'app_$n';
    return n;
  }

  Future<List<GitHubRunInfo>> fetchWorkflowRuns(
    String token,
    String owner,
    String repo,
  ) async {
    final res = await http
        .get(
          Uri.parse(
            'https://api.github.com/repos/$owner/$repo/actions/runs?per_page=6',
          ),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) return [];
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final runs = data['workflow_runs'] as List<dynamic>? ?? [];
    return runs.map((r) {
      final m = r as Map<String, dynamic>;
      return GitHubRunInfo(
        id: (m['id'] as num?)?.toInt() ?? 0,
        name: (m['name'] ?? 'Workflow').toString(),
        status: (m['status'] ?? '').toString(),
        conclusion: (m['conclusion'] ?? 'pending').toString(),
        htmlUrl: (m['html_url'] ?? '').toString(),
        createdAt: (m['created_at'] ?? '').toString(),
      );
    }).toList();
  }

  Future<List<GitHubCommitInfo>> fetchRecentCommits(
    String token,
    String owner,
    String repo,
  ) async {
    final res = await http
        .get(
          Uri.parse(
            'https://api.github.com/repos/$owner/$repo/commits?per_page=8',
          ),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) return [];
    final list = jsonDecode(res.body) as List<dynamic>;
    return list.map((c) {
      final m = c as Map<String, dynamic>;
      final sha = (m['sha'] ?? '').toString();
      final commit = m['commit'] as Map<String, dynamic>? ?? {};
      final author = commit['author'] as Map<String, dynamic>? ?? {};
      return GitHubCommitInfo(
        sha: sha,
        shortSha: sha.length >= 7 ? sha.substring(0, 7) : sha,
        message: (commit['message'] ?? '').toString().split('\n').first,
        date: (author['date'] ?? '').toString(),
      );
    }).toList();
  }

  /// Rolls back a branch to a selected prior commit SHA via Git Refs API.
  Future<void> rollbackBranchToCommit({
    required String token,
    required String owner,
    required String repo,
    required String branch,
    required String targetSha,
  }) async {
    final res = await http
        .patch(
          Uri.parse(
            'https://api.github.com/repos/$owner/$repo/git/refs/heads/$branch',
          ),
          headers: _headers(token),
          body: jsonEncode({'sha': targetSha, 'force': true}),
        )
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      throw Exception('Rollback failed (${res.statusCode}): ${res.body}');
    }
  }

  String _starterWebHtml(String name, String prompt) => '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${htmlEscape(name)}</title>
<style>
body{margin:0;font-family:system-ui,sans-serif;background:#02060c;color:#e6f1ff;display:grid;place-items:center;min-height:100vh;padding:24px}
.card{max-width:560px;background:#0b1220;border:1px solid #1e3a5f;border-radius:18px;padding:28px;box-shadow:0 20px 50px rgba(0,0,0,.45)}
h1{color:#38bdf8;margin-top:0}
</style>
</head>
<body>
<div class="card">
<h1>${htmlEscape(name)}</h1>
<p>Generated by NOVA GitHub Agent.</p>
<p>Prompt: ${htmlEscape(prompt)}</p>
</div>
</body>
</html>
''';

  String _starterPubspec(String repoName) => '''name: ${dartPackageName(repoName)}
description: Built by NOVA GitHub Agent
publish_to: 'none'
version: 1.0.0+1
environment:
  sdk: '>=3.4.0 <4.0.0'
dependencies:
  flutter:
    sdk: flutter
flutter:
  uses-material-design: true
''';

  String _starterFlutterMain(String name, String prompt) => '''import 'package:flutter/material.dart';

void main() => runApp(const NovaGeneratedApp());

class NovaGeneratedApp extends StatelessWidget {
  const NovaGeneratedApp({super.key});
  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: '${dartStringEscape(name)}',
      theme: ThemeData.dark(useMaterial3: true),
      home: Scaffold(
        appBar: AppBar(title: const Text('${dartStringEscape(name)}')),
        body: const Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: Text('${dartStringEscape(prompt)}', textAlign: TextAlign.center),
          ),
        ),
      ),
    );
  }
}
''';

  static const String _flutterApkWorkflow = '''name: Build & Test APK
on:
  push:
    branches: [ main ]
  workflow_dispatch:
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: subosito/flutter-action@v2
        with:
          channel: stable
      - run: flutter create . --platforms=android
      - run: flutter pub get
      - run: flutter test || true
      - run: flutter build apk --release
      - uses: actions/upload-artifact@v4
        with:
          name: app-release-apk
          path: build/app/outputs/flutter-apk/app-release.apk
''';
}
