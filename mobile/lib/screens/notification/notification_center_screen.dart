import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'dart:convert';

class NotificationCenterScreen extends StatefulWidget {
  const NotificationCenterScreen({super.key});

  /// 푸시 수신 시 호출하여 로컬 저장
  static Future<void> saveNotification({
    required String title,
    required String body,
    Map<String, dynamic>? data,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    final list = prefs.getStringList('local_notifications') ?? [];
    list.add(jsonEncode({
      'title': title,
      'body': body,
      'data': data ?? {},
      'timestamp': DateTime.now().millisecondsSinceEpoch,
      'read': false,
    }));
    // 최대 100개 유지
    if (list.length > 100) {
      list.removeRange(0, list.length - 100);
    }
    await prefs.setStringList('local_notifications', list);
  }

  @override
  State<NotificationCenterScreen> createState() => _NotificationCenterScreenState();
}

class _NotificationCenterScreenState extends State<NotificationCenterScreen> {
  List<Map<String, dynamic>> _notifications = [];
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadNotifications();
  }

  Future<void> _loadNotifications() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getStringList('local_notifications') ?? [];
    final notifications = raw.map((e) {
      try {
        return Map<String, dynamic>.from(jsonDecode(e));
      } catch (_) {
        return <String, dynamic>{};
      }
    }).where((n) => n.isNotEmpty).toList();

    // 최신순 정렬
    notifications.sort((a, b) {
      final aTime = a['timestamp'] as int? ?? 0;
      final bTime = b['timestamp'] as int? ?? 0;
      return bTime.compareTo(aTime);
    });

    setState(() {
      _notifications = notifications;
      _isLoading = false;
    });
  }

  Future<void> _clearAll() async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('알림 삭제'),
        content: const Text('모든 알림을 삭제하시겠습니까?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('취소')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('삭제')),
        ],
      ),
    );
    if (confirm == true) {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove('local_notifications');
      setState(() => _notifications = []);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('알림'),
        actions: [
          if (_notifications.isNotEmpty)
            IconButton(
              icon: const Icon(Icons.delete_sweep),
              tooltip: '전체 삭제',
              onPressed: _clearAll,
            ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _notifications.isEmpty
              ? Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(Icons.notifications_none, size: 64, color: Colors.grey[300]),
                      const SizedBox(height: 16),
                      Text('알림이 없습니다', style: TextStyle(fontSize: 16, color: Colors.grey[600])),
                    ],
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _loadNotifications,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: _notifications.length,
                    separatorBuilder: (_, __) => const Divider(height: 1),
                    itemBuilder: (context, index) {
                      final noti = _notifications[index];
                      final title = noti['title'] as String? ?? '';
                      final body = noti['body'] as String? ?? '';
                      final timestamp = noti['timestamp'] as int? ?? 0;

                      return ListTile(
                        leading: CircleAvatar(
                          backgroundColor: Theme.of(context).primaryColor.withAlpha(25),
                          child: Icon(Icons.notifications, color: Theme.of(context).primaryColor),
                        ),
                        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text(body, maxLines: 2, overflow: TextOverflow.ellipsis),
                        trailing: Text(
                          _formatTime(timestamp),
                          style: TextStyle(fontSize: 12, color: Colors.grey[500]),
                        ),
                      );
                    },
                  ),
                ),
    );
  }

  String _formatTime(int timestamp) {
    if (timestamp == 0) return '';
    final date = DateTime.fromMillisecondsSinceEpoch(timestamp);
    final now = DateTime.now();
    final diff = now.difference(date);
    if (diff.inMinutes < 60) return '${diff.inMinutes}분 전';
    if (diff.inHours < 24) return '${diff.inHours}시간 전';
    if (diff.inDays < 7) return '${diff.inDays}일 전';
    return '${date.month}/${date.day}';
  }
}
