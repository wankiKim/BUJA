import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/subscription_provider.dart';

class SubscriptionScreen extends StatefulWidget {
  const SubscriptionScreen({super.key});

  @override
  State<SubscriptionScreen> createState() => _SubscriptionScreenState();
}

class _SubscriptionScreenState extends State<SubscriptionScreen> {
  @override
  void initState() {
    super.initState();
    context.read<SubscriptionProvider>().loadStatus();
  }

  @override
  Widget build(BuildContext context) {
    final subProvider = context.watch<SubscriptionProvider>();

    return Scaffold(
      appBar: AppBar(
        title: const Text('구독 관리'),
        elevation: 0,
      ),
      body: subProvider.isLoading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: () => subProvider.loadStatus(),
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  // 현재 등급 카드
                  _buildCurrentTierCard(subProvider),
                  const SizedBox(height: 24),

                  // 사용량 카드
                  _buildUsageCard(subProvider),
                  const SizedBox(height: 24),

                  // 플랜 비교
                  const Text(
                    '구독 플랜',
                    style: TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 12),
                  _buildPlanCard(
                    title: 'Free',
                    price: '무료',
                    features: ['일 10회 검색', 'AI 투자분석', '관심단지 관리'],
                    color: Colors.grey,
                    isCurrent: subProvider.tier == 'free',
                    onUpgrade: null,
                  ),
                  const SizedBox(height: 12),
                  _buildPlanCard(
                    title: 'Gold',
                    price: '월 3,000원',
                    features: ['일 30회 검색', 'AI 투자분석', '관심단지 관리', '우선 분석'],
                    color: const Color(0xFFFFB300),
                    isCurrent: subProvider.tier == 'gold',
                    onUpgrade: subProvider.tier == 'free'
                        ? () => _showPurchaseDialog('gold')
                        : null,
                  ),
                  const SizedBox(height: 12),
                  _buildPlanCard(
                    title: 'VIP',
                    price: '월 10,000원',
                    features: ['일 100회 검색', 'AI 투자분석', '관심단지 관리', '우선 분석', '전문가 리포트'],
                    color: const Color(0xFF7C4DFF),
                    isCurrent: subProvider.tier == 'vip',
                    onUpgrade: subProvider.tier != 'vip'
                        ? () => _showPurchaseDialog('vip')
                        : null,
                  ),

                  const SizedBox(height: 24),

                  // 구독 복원 버튼
                  OutlinedButton.icon(
                    onPressed: _showRestoreDialog,
                    icon: const Icon(Icons.restore),
                    label: const Text('구독 복원'),
                    style: OutlinedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Center(
                    child: Text(
                      '앱을 재설치하셨나요? 이전 구독을 복원할 수 있습니다.',
                      style: TextStyle(fontSize: 12, color: Colors.grey[500]),
                    ),
                  ),
                  const SizedBox(height: 32),
                ],
              ),
            ),
    );
  }

  Widget _buildCurrentTierCard(SubscriptionProvider subProvider) {
    return Card(
      elevation: 4,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Container(
        padding: const EdgeInsets.all(24),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          gradient: LinearGradient(
            colors: [
              subProvider.tierColor,
              subProvider.tierColor.withAlpha(180),
            ],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  '현재 등급',
                  style: TextStyle(
                    color: Colors.white70,
                    fontSize: 14,
                  ),
                ),
                if (subProvider.autoRenew)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(
                      color: Colors.white.withAlpha(50),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: const Text(
                      '자동 갱신',
                      style: TextStyle(color: Colors.white, fontSize: 11),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              subProvider.tierDisplayName,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 36,
                fontWeight: FontWeight.bold,
              ),
            ),
            if (subProvider.expiresAt != null) ...[
              const SizedBox(height: 8),
              Text(
                '만료일: ${_formatDate(subProvider.expiresAt!)}',
                style: const TextStyle(
                  color: Colors.white70,
                  fontSize: 13,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildUsageCard(SubscriptionProvider subProvider) {
    final progress = subProvider.isUnlimited
        ? 0.0
        : subProvider.dailyLimit > 0
            ? subProvider.usedToday / subProvider.dailyLimit
            : 0.0;

    return Card(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              '오늘 사용량',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  subProvider.isUnlimited
                      ? '${subProvider.usedToday}회 사용'
                      : '${subProvider.usedToday} / ${subProvider.dailyLimit}회',
                  style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
                ),
                Text(
                  subProvider.isUnlimited
                      ? '무제한'
                      : '${subProvider.remainingToday}회 남음',
                  style: TextStyle(
                    fontSize: 14,
                    color: subProvider.remainingToday > 3 || subProvider.isUnlimited
                        ? Colors.green[700]
                        : Colors.red[700],
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
            if (!subProvider.isUnlimited) ...[
              const SizedBox(height: 12),
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: LinearProgressIndicator(
                  value: progress.clamp(0.0, 1.0),
                  minHeight: 8,
                  backgroundColor: Colors.grey[200],
                  valueColor: AlwaysStoppedAnimation<Color>(
                    progress > 0.8 ? Colors.red : Theme.of(context).primaryColor,
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildPlanCard({
    required String title,
    required String price,
    required List<String> features,
    required Color color,
    required bool isCurrent,
    required VoidCallback? onUpgrade,
  }) {
    return Card(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: isCurrent
            ? BorderSide(color: color, width: 2)
            : BorderSide.none,
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: color.withAlpha(30),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        title,
                        style: TextStyle(
                          color: color,
                          fontWeight: FontWeight.bold,
                          fontSize: 16,
                        ),
                      ),
                    ),
                    if (isCurrent) ...[
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: Colors.green.withAlpha(25),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: const Text(
                          '현재',
                          style: TextStyle(
                            color: Colors.green,
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
                Text(
                  price,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            ...features.map((f) => Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Row(
                    children: [
                      Icon(Icons.check_circle, size: 16, color: color),
                      const SizedBox(width: 8),
                      Text(f, style: const TextStyle(fontSize: 14)),
                    ],
                  ),
                )),
            if (onUpgrade != null) ...[
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: onUpgrade,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: color,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(8),
                    ),
                  ),
                  child: Text('$title 시작하기'),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  void _showPurchaseDialog(String tier) {
    final tierName = tier == 'gold' ? 'Gold' : 'VIP';
    final price = tier == 'gold' ? '3,000' : '10,000';

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('$tierName 구독'),
        content: Text(
          '$tierName 플랜 (월 $price원)을 구독하시겠습니까?\n\n'
          '인앱 결제가 진행됩니다.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('취소'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('인앱 결제는 스토어 출시 후 활성화됩니다.'),
                ),
              );
            },
            child: const Text('구독하기'),
          ),
        ],
      ),
    );
  }

  void _showRestoreDialog() {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('구독 복원'),
        content: const Text(
          '이전에 구매한 구독을 복원합니다.\n'
          '앱 재설치 후 기존 구독을 다시 활성화할 수 있습니다.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('취소'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('구독 복원은 스토어 출시 후 활성화됩니다.'),
                ),
              );
            },
            child: const Text('복원하기'),
          ),
        ],
      ),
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
