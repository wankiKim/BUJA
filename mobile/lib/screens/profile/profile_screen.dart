import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../providers/auth_provider.dart';
import '../../providers/subscription_provider.dart';
import '../../providers/theme_provider.dart';
import '../subscription/subscription_screen.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  void _showEditNameDialog() {
    final authProvider = context.read<AuthProvider>();
    final controller = TextEditingController(text: authProvider.user?['name'] ?? '');

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('이름 변경'),
        content: TextField(
          controller: controller,
          decoration: const InputDecoration(
            labelText: '이름',
            border: OutlineInputBorder(),
          ),
          autofocus: true,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('취소'),
          ),
          TextButton(
            onPressed: () async {
              final name = controller.text.trim();
              if (name.isEmpty) return;
              Navigator.pop(ctx);
              final success = await authProvider.updateProfile(name: name);
              if (mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(success ? '이름이 변경되었습니다.' : authProvider.error ?? '변경 실패')),
                );
              }
            },
            child: const Text('저장'),
          ),
        ],
      ),
    );
  }

  void _showChangePasswordDialog() {
    final currentPwController = TextEditingController();
    final newPwController = TextEditingController();
    final confirmPwController = TextEditingController();

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('비밀번호 변경'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: currentPwController,
              obscureText: true,
              decoration: const InputDecoration(
                labelText: '현재 비밀번호',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: newPwController,
              obscureText: true,
              decoration: const InputDecoration(
                labelText: '새 비밀번호 (6자 이상)',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: confirmPwController,
              obscureText: true,
              decoration: const InputDecoration(
                labelText: '새 비밀번호 확인',
                border: OutlineInputBorder(),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('취소'),
          ),
          TextButton(
            onPressed: () async {
              final currentPw = currentPwController.text;
              final newPw = newPwController.text;
              final confirmPw = confirmPwController.text;

              if (currentPw.isEmpty || newPw.isEmpty) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('모든 필드를 입력해주세요.')),
                );
                return;
              }
              if (newPw.length < 6) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('새 비밀번호는 6자 이상이어야 합니다.')),
                );
                return;
              }
              if (newPw != confirmPw) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('새 비밀번호가 일치하지 않습니다.')),
                );
                return;
              }

              Navigator.pop(ctx);
              final authProvider = context.read<AuthProvider>();
              final success = await authProvider.changePassword(
                currentPassword: currentPw,
                newPassword: newPw,
              );
              if (mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(success ? '비밀번호가 변경되었습니다.' : authProvider.error ?? '변경 실패')),
                );
              }
            },
            child: const Text('변경'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final authProvider = context.watch<AuthProvider>();
    final subProvider = context.watch<SubscriptionProvider>();
    final user = authProvider.user;

    return Scaffold(
      appBar: AppBar(
        title: const Text('내 정보'),
        elevation: 0,
      ),
      body: ListView(
        children: [
          // 프로필 헤더 + 등급 배지
          Container(
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              color: Theme.of(context).primaryColor,
              borderRadius: const BorderRadius.only(
                bottomLeft: Radius.circular(24),
                bottomRight: Radius.circular(24),
              ),
            ),
            child: Column(
              children: [
                Stack(
                  alignment: Alignment.bottomRight,
                  children: [
                    CircleAvatar(
                      radius: 50,
                      backgroundColor: Colors.white,
                      child: Text(
                        (user?['name'] ?? user?['email'] ?? 'U').substring(0, 1).toUpperCase(),
                        style: TextStyle(
                          fontSize: 36,
                          fontWeight: FontWeight.bold,
                          color: Theme.of(context).primaryColor,
                        ),
                      ),
                    ),
                    // 등급 배지
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: subProvider.tierColor,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: Colors.white, width: 2),
                      ),
                      child: Text(
                        subProvider.tierDisplayName,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Text(
                  user?['name'] ?? '사용자',
                  style: const TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.bold,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  user?['email'] ?? '',
                  style: const TextStyle(
                    fontSize: 14,
                    color: Colors.white70,
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // 구독 관리 섹션
          _buildSection(
            context,
            '구독 관리',
            [
              _buildListTile(
                context,
                Icons.workspace_premium,
                '현재 등급',
                subProvider.tierDisplayName,
                trailing: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: subProvider.tierColor.withAlpha(30),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    subProvider.tierDisplayName,
                    style: TextStyle(
                      color: subProvider.tierColor,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ),
              _buildListTile(
                context,
                Icons.analytics_outlined,
                '오늘 검색',
                subProvider.isUnlimited
                    ? '${subProvider.usedToday}회 (무제한)'
                    : '${subProvider.usedToday}/${subProvider.dailyLimit}회 (${subProvider.remainingToday}회 남음)',
              ),
              if (subProvider.expiresAt != null)
                _buildListTile(
                  context,
                  Icons.event_outlined,
                  '만료일',
                  _formatDate(subProvider.expiresAt!),
                ),
              _buildListTile(
                context,
                Icons.upgrade_outlined,
                '구독 관리',
                '',
                onTap: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => const SubscriptionScreen()),
                  );
                },
              ),
            ],
          ),

          // 계정 정보
          _buildSection(
            context,
            '계정 정보',
            [
              _buildListTile(
                context,
                Icons.person_outline,
                '이름',
                user?['name'] ?? '-',
                onTap: _showEditNameDialog,
              ),
              _buildListTile(
                context,
                Icons.email_outlined,
                '이메일',
                user?['email'] ?? '-',
              ),
              _buildListTile(
                context,
                Icons.phone_outlined,
                '전화번호',
                user?['phone'] ?? '미등록',
              ),
              _buildListTile(
                context,
                Icons.lock_outline,
                '비밀번호 변경',
                '',
                onTap: _showChangePasswordDialog,
              ),
            ],
          ),

          // 앱 설정
          _buildSection(
            context,
            '앱 설정',
            [
              _buildListTile(
                context,
                Icons.notifications_outlined,
                '푸시 알림',
                user?['pushEnabled'] == true ? '켜짐' : '꺼짐',
                trailing: Switch(
                  value: user?['pushEnabled'] ?? false,
                  onChanged: (value) async {
                    final messenger = ScaffoldMessenger.of(context);
                    final success = await authProvider.updatePushSettings(value);
                    if (mounted && !success) {
                      messenger.showSnackBar(
                        SnackBar(content: Text(authProvider.error ?? '설정 변경 실패')),
                      );
                    }
                  },
                ),
              ),
              Builder(
                builder: (context) {
                  final themeProvider = context.watch<ThemeProvider>();
                  final isDark = themeProvider.themeMode == ThemeMode.dark ||
                      (themeProvider.themeMode == ThemeMode.system &&
                          MediaQuery.of(context).platformBrightness == Brightness.dark);
                  return _buildListTile(
                    context,
                    isDark ? Icons.dark_mode_outlined : Icons.light_mode_outlined,
                    '다크 모드',
                    isDark ? '켜짐' : '꺼짐',
                    trailing: Switch(
                      value: isDark,
                      onChanged: (value) {
                        themeProvider.setThemeMode(value ? ThemeMode.dark : ThemeMode.light);
                      },
                    ),
                  );
                },
              ),
              _buildListTile(
                context,
                Icons.language_outlined,
                '언어',
                '한국어',
              ),
            ],
          ),

          // 기타
          _buildSection(
            context,
            '기타',
            [
              _buildListTile(
                context,
                Icons.description_outlined,
                '이용약관',
                '',
                onTap: () {
                  launchUrl(Uri.parse('https://buja.app/terms'), mode: LaunchMode.inAppBrowserView);
                },
              ),
              _buildListTile(
                context,
                Icons.privacy_tip_outlined,
                '개인정보처리방침',
                '',
                onTap: () {
                  launchUrl(Uri.parse('https://buja.app/privacy'), mode: LaunchMode.inAppBrowserView);
                },
              ),
              _buildListTile(
                context,
                Icons.info_outline,
                '앱 버전',
                '1.0.0+1',
              ),
            ],
          ),

          const SizedBox(height: 16),

          // 로그아웃 버튼
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: OutlinedButton(
              onPressed: () async {
                final auth = context.read<AuthProvider>();
                final sub = context.read<SubscriptionProvider>();
                final confirm = await showDialog<bool>(
                  context: context,
                  builder: (ctx) => AlertDialog(
                    title: const Text('로그아웃'),
                    content: const Text('로그아웃 하시겠습니까?'),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(ctx, false),
                        child: const Text('취소'),
                      ),
                      TextButton(
                        onPressed: () => Navigator.pop(ctx, true),
                        child: const Text('로그아웃'),
                      ),
                    ],
                  ),
                );

                if (confirm == true && mounted) {
                  await auth.logout();
                  sub.reset();
                  if (mounted) {
                    Navigator.of(context).pushNamedAndRemoveUntil('/login', (route) => false);
                  }
                }
              },
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.red,
                side: const BorderSide(color: Colors.red),
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              child: const Text(
                '로그아웃',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
          ),
          const SizedBox(height: 32),
        ],
      ),
    );
  }

  Widget _buildSection(BuildContext context, String title, List<Widget> children) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
          child: Text(
            title,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.bold,
              color: Colors.grey,
            ),
          ),
        ),
        Card(
          margin: const EdgeInsets.symmetric(horizontal: 16),
          child: Column(children: children),
        ),
      ],
    );
  }

  Widget _buildListTile(
    BuildContext context,
    IconData icon,
    String title,
    String subtitle, {
    VoidCallback? onTap,
    Widget? trailing,
  }) {
    return ListTile(
      leading: Icon(icon, color: Theme.of(context).primaryColor),
      title: Text(title),
      subtitle: subtitle.isNotEmpty ? Text(subtitle) : null,
      trailing: trailing ?? (onTap != null ? const Icon(Icons.chevron_right) : null),
      onTap: onTap,
    );
  }

  String _formatDate(String dateStr) {
    try {
      final date = DateTime.parse(dateStr);
      return '${date.year}.${date.month.toString().padLeft(2, '0')}.${date.day.toString().padLeft(2, '0')}';
    } catch (e) {
      return dateStr;
    }
  }
}
