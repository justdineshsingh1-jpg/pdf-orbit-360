import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/github_agent_service.dart';

/// In-app GitHub Coding & Deployment Agent:
/// 1. Connect to GitHub via PAT
/// 2. Inspect existing repositories, diagnose bugs & propose approved edits
/// 3. Create & deploy new Web Apps (GitHub Pages) or Flutter APKs (GitHub Actions)
/// 4. Monitor CI runs & roll back unsuccessful deployments
class GitHubBuilderScreen extends StatefulWidget {
  const GitHubBuilderScreen({super.key});

  @override
  State<GitHubBuilderScreen> createState() => _GitHubBuilderScreenState();
}

class _GitHubBuilderScreenState extends State<GitHubBuilderScreen> {
  final _svc = GitHubAgentService.instance;
  final _patCtrl = TextEditingController();
  final _repoNameCtrl = TextEditingController(text: 'nova-generated-app');
  final _promptCtrl = TextEditingController();
  final _fileCtrl = TextEditingController(text: 'README.md');
  final _fixPromptCtrl = TextEditingController();

  String? _token;
  String? _username;
  String _scopes = '';
  String _appKind = 'web';
  bool _busy = false;
  String _status = 'Connect your GitHub Personal Access Token (repo + workflow scopes).';

  List<GitHubRepoSummary> _repos = [];
  GitHubRepoSummary? _selectedRepo;
  List<String> _repoFiles = [];
  List<GitHubRunInfo> _runs = [];
  List<GitHubCommitInfo> _commits = [];
  GitHubProposedChange? _proposal;

  @override
  void initState() {
    super.initState();
    _restoreSession();
  }

  Future<void> _restoreSession() async {
    final t = await _svc.getToken();
    final u = await _svc.getSavedUsername();
    if (t != null && t.isNotEmpty) {
      setState(() {
        _token = t;
        _username = u;
        _status = 'Connected as ${u ?? 'GitHub user'}';
      });
      await _loadRepos();
    }
  }

  Future<void> _login() async {
    setState(() {
      _busy = true;
      _status = 'Authenticating with GitHub...';
    });
    try {
      final info = await _svc.loginWithPat(_patCtrl.text);
      final t = await _svc.getToken();
      setState(() {
        _token = t;
        _username = info.login;
        _scopes = info.scopes;
        _status = 'Connected as ${info.login} (${info.scopes})';
      });
      await _loadRepos();
    } catch (e) {
      setState(() => _status = 'Error: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _loadRepos() async {
    if (_token == null) return;
    setState(() => _busy = true);
    try {
      final list = await _svc.listRepos(_token!);
      setState(() {
        _repos = list;
        if (list.isNotEmpty && _selectedRepo == null) {
          _selectedRepo = list.first;
        }
      });
      if (_selectedRepo != null) {
        await _inspectSelectedRepo();
      }
    } catch (e) {
      setState(() => _status = 'Repo load error: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _inspectSelectedRepo() async {
    if (_token == null || _selectedRepo == null) return;
    final r = _selectedRepo!;
    setState(() {
      _busy = true;
      _proposal = null;
      _status = 'Inspecting ${r.fullName}...';
    });
    try {
      final files = await _svc.fetchRepoTree(_token!, r.owner, r.name, r.defaultBranch);
      final runs = await _svc.fetchWorkflowRuns(_token!, r.owner, r.name);
      final commits = await _svc.fetchRecentCommits(_token!, r.owner, r.name);
      setState(() {
        _repoFiles = files;
        _runs = runs;
        _commits = commits;
        if (files.isNotEmpty && !files.contains(_fileCtrl.text)) {
          _fileCtrl.text = files.first;
        }
        _status = 'Loaded ${files.length} files, ${runs.length} CI runs, ${commits.length} commits.';
      });
    } catch (e) {
      setState(() => _status = 'Inspect error: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _proposeAuditFix() async {
    if (_token == null || _selectedRepo == null) return;
    setState(() {
      _busy = true;
      _proposal = null;
      _status = 'AI auditing ${_fileCtrl.text}...';
    });
    try {
      final p = await _svc.auditAndProposeFix(
        token: _token!,
        repo: _selectedRepo!,
        targetFile: _fileCtrl.text.trim(),
        instruction: _fixPromptCtrl.text.trim().isEmpty
            ? 'Identify bugs and architectural issues and fix them cleanly.'
            : _fixPromptCtrl.text.trim(),
      );
      setState(() {
        _proposal = p;
        _status = 'Proposal ready — review and approve before pushing.';
      });
    } catch (e) {
      setState(() => _status = 'Audit error: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _approveAndPushProposal() async {
    if (_token == null || _selectedRepo == null || _proposal == null) return;
    final r = _selectedRepo!;
    final p = _proposal!;
    setState(() {
      _busy = true;
      _status = 'Pushing approved change to ${r.fullName}...';
    });
    try {
      await _svc.upsertFile(
        _token!,
        r.owner,
        r.name,
        p.filePath,
        p.updatedContent,
        p.commitMessage,
      );
      setState(() {
        _proposal = null;
        _status = 'Published "${p.commitMessage}" to ${r.fullName}.';
      });
      await _inspectSelectedRepo();
    } catch (e) {
      setState(() => _status = 'Push failed: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _createNewApp() async {
    if (_token == null || _username == null) return;
    final name = _repoNameCtrl.text.trim().replaceAll(' ', '-').toLowerCase();
    final prompt = _promptCtrl.text.trim();
    if (name.isEmpty || prompt.isEmpty) {
      setState(() => _status = 'Enter both repository name and app prompt.');
      return;
    }
    setState(() => _busy = true);
    try {
      final res = await _svc.createAndDeployProject(
        token: _token!,
        owner: _username!,
        repoName: name,
        appKind: _appKind,
        prompt: prompt,
        onProgress: (msg) => setState(() => _status = msg),
      );
      setState(() => _status = 'Deployed! Repo: ${res.repoUrl}');
      await _loadRepos();
      final uri = Uri.parse(res.liveOrActionsUrl);
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (e) {
      setState(() => _status = 'Deploy error: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _rollbackCommit(GitHubCommitInfo commit) async {
    if (_token == null || _selectedRepo == null) return;
    final r = _selectedRepo!;
    setState(() {
      _busy = true;
      _status = 'Rolling back ${r.name} (${r.defaultBranch}) to ${commit.shortSha}...';
    });
    try {
      await _svc.rollbackBranchToCommit(
        token: _token!,
        owner: r.owner,
        repo: r.name,
        branch: r.defaultBranch,
        targetSha: commit.sha,
      );
      setState(() => _status = 'Rolled back ${r.name} to ${commit.shortSha}.');
      await _inspectSelectedRepo();
    } catch (e) {
      setState(() => _status = 'Rollback failed: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF02060C),
      appBar: AppBar(
        backgroundColor: const Color(0xFF070D18),
        foregroundColor: const Color(0xFF38BDF8),
        title: const Text('NOVA GitHub Agent'),
        actions: [
          if (_token != null)
            IconButton(
              tooltip: 'Disconnect GitHub',
              icon: const Icon(Icons.logout_rounded),
              onPressed: () async {
                await _svc.clearToken();
                setState(() {
                  _token = null;
                  _username = null;
                  _repos = [];
                  _selectedRepo = null;
                  _status = 'Disconnected from GitHub.';
                });
              },
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFF0B1220),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFF1E3A5F)),
            ),
            child: Row(
              children: [
                if (_busy)
                  const Padding(
                    padding: EdgeInsets.only(right: 10),
                    child: SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Color(0xFF38BDF8),
                      ),
                    ),
                  ),
                Expanded(
                  child: Text(
                    _status,
                    style: const TextStyle(color: Color(0xFFE6F1FF), fontSize: 12.5),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          if (_token == null) ...[
            TextField(
              controller: _patCtrl,
              obscureText: true,
              decoration: const InputDecoration(
                labelText: 'GitHub Personal Access Token (PAT)',
                hintText: 'ghp_... or github_pat_...',
              ),
            ),
            const SizedBox(height: 10),
            FilledButton.icon(
              onPressed: _busy ? null : _login,
              icon: const Icon(Icons.login_rounded),
              label: const Text('Connect GitHub Account'),
            ),
          ] else ...[
            Text(
              'Connected: $_username  $_scopes',
              style: const TextStyle(
                color: Color(0xFF38BDF8),
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 16),
            const Text(
              'BUILD & DEPLOY NEW APP',
              style: TextStyle(
                color: Color(0xFF38BDF8),
                fontSize: 12,
                fontWeight: FontWeight.w800,
                letterSpacing: 1.2,
              ),
            ),
            const SizedBox(height: 8),
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'web', label: Text('Web App (Pages)')),
                ButtonSegment(value: 'flutter', label: Text('Android APK (CI)')),
              ],
              selected: {_appKind},
              onSelectionChanged: (s) => setState(() => _appKind = s.first),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _repoNameCtrl,
              decoration: const InputDecoration(labelText: 'New Repository Name'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _promptCtrl,
              maxLines: 3,
              decoration: const InputDecoration(
                labelText: 'Describe the Web App or Android App to build',
              ),
            ),
            const SizedBox(height: 8),
            FilledButton.icon(
              onPressed: _busy ? null : _createNewApp,
              icon: const Icon(Icons.rocket_launch_rounded),
              label: const Text('Generate, Push & Build'),
            ),
            const Divider(height: 28),
            const Text(
              'INSPECT, AUDIT, MONITOR & ROLLBACK',
              style: TextStyle(
                color: Color(0xFF38BDF8),
                fontSize: 12,
                fontWeight: FontWeight.w800,
                letterSpacing: 1.2,
              ),
            ),
            const SizedBox(height: 8),
            if (_repos.isNotEmpty)
              DropdownButtonFormField<GitHubRepoSummary>(
                initialValue: _selectedRepo,
                items: _repos
                    .map(
                      (r) => DropdownMenuItem(
                        value: r,
                        child: Text(r.fullName, overflow: TextOverflow.ellipsis),
                      ),
                    )
                    .toList(),
                onChanged: (r) {
                  setState(() => _selectedRepo = r);
                  _inspectSelectedRepo();
                },
                decoration: const InputDecoration(labelText: 'Repository'),
              ),
            const SizedBox(height: 8),
            TextField(
              controller: _fileCtrl,
              decoration: InputDecoration(
                labelText: 'File path to inspect (${_repoFiles.length} files indexed)',
              ),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _fixPromptCtrl,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Audit / modification instruction',
              ),
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: _busy ? null : _proposeAuditFix,
              icon: const Icon(Icons.search_rounded),
              label: const Text('Inspect & Propose Targeted Fix'),
            ),
            if (_proposal != null) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFF0E1A2B),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFF38BDF8)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Proposed Commit: ${_proposal!.commitMessage}',
                      style: const TextStyle(
                        color: Color(0xFF38BDF8),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(_proposal!.summary),
                    const SizedBox(height: 8),
                    FilledButton.icon(
                      onPressed: _busy ? null : _approveAndPushProposal,
                      icon: const Icon(Icons.check_circle_outline),
                      label: const Text('Approve & Push Change'),
                    ),
                  ],
                ),
              ),
            ],
            if (_runs.isNotEmpty) ...[
              const SizedBox(height: 16),
              const Text(
                'CI / BUILD RUNS',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
              ),
              ..._runs.map(
                (run) => ListTile(
                  dense: true,
                  title: Text('${run.name} (${run.status})'),
                  subtitle: Text('Result: ${run.conclusion}'),
                  trailing: IconButton(
                    icon: const Icon(Icons.open_in_new),
                    onPressed: () => launchUrl(
                      Uri.parse(run.htmlUrl),
                      mode: LaunchMode.externalApplication,
                    ),
                  ),
                ),
              ),
            ],
            if (_commits.isNotEmpty) ...[
              const SizedBox(height: 12),
              const Text(
                'RECENT COMMITS (ROLLBACK)',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
              ),
              ..._commits.map(
                (c) => ListTile(
                  dense: true,
                  title: Text(c.message, maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text(c.shortSha),
                  trailing: TextButton(
                    onPressed: _busy ? null : () => _rollbackCommit(c),
                    child: const Text('Rollback'),
                  ),
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }
}
