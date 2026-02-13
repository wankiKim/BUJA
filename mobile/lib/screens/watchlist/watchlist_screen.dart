import 'package:flutter/material.dart';
import '../../services/api_service.dart';
import '../home/main_screen.dart';
import 'watchlist_detail_screen.dart';

class WatchlistScreen extends StatefulWidget {
  const WatchlistScreen({super.key});

  @override
  State<WatchlistScreen> createState() => _WatchlistScreenState();
}

class _WatchlistScreenState extends State<WatchlistScreen> {
  final _apiService = ApiService();
  List<dynamic> _watchlist = [];
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadWatchlist();
  }

  Future<void> _loadWatchlist() async {
    setState(() {
      _isLoading = true;
    });

    try {
      final watchlist = await _apiService.getWatchlist();
      setState(() {
        _watchlist = watchlist;
        _isLoading = false;
      });
    } catch (e) {
      setState(() {
        _isLoading = false;
      });
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('로딩 실패: $e')),
        );
      }
    }
  }

  Future<void> _deleteFromWatchlist(String id) async {
    try {
      await _apiService.deleteWatchlist(id);
      _loadWatchlist();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('삭제되었습니다')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('삭제 실패: $e')),
        );
      }
    }
  }

  void _showDeleteDialog(String id, String apartmentName) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('관심단지 삭제'),
        content: Text('$apartmentName을(를) 관심단지에서 삭제하시겠습니까?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('취소'),
          ),
          TextButton(
            onPressed: () {
              Navigator.pop(context);
              _deleteFromWatchlist(id);
            },
            style: TextButton.styleFrom(foregroundColor: Colors.red),
            child: const Text('삭제'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('관심단지'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadWatchlist,
            tooltip: '새로고침',
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _watchlist.isEmpty
              ? _buildEmptyState()
              : RefreshIndicator(
                  onRefresh: _loadWatchlist,
                  child: ListView.builder(
                    padding: const EdgeInsets.all(16),
                    itemCount: _watchlist.length,
                    itemBuilder: (context, index) {
                      final item = _watchlist[index];
                      return _buildWatchlistCard(item);
                    },
                  ),
                ),
    );
  }

  Widget _buildEmptyState() {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Container(
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              color: Colors.blue.withAlpha(20),
              shape: BoxShape.circle,
            ),
            child: Icon(
              Icons.favorite_border,
              size: 80,
              color: Colors.blue[300],
            ),
          ),
          const SizedBox(height: 24),
          Text(
            '관심단지가 없습니다',
            style: TextStyle(
              fontSize: 20,
              color: Colors.grey[700],
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            '아파트를 검색하고 관심단지에 추가해보세요\nAI 분석 후 간편하게 등록할 수 있습니다',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 14,
              color: Colors.grey[500],
              height: 1.5,
            ),
          ),
          const SizedBox(height: 24),
          ElevatedButton.icon(
            onPressed: () {
              MainScreen.switchTab(context, 0); // 검색 탭으로 전환
            },
            icon: const Icon(Icons.search),
            label: const Text('아파트 검색하기'),
            style: ElevatedButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildWatchlistCard(Map<String, dynamic> item) {
    final apartmentName = item['apartmentName'] ?? '';
    final region = item['region'] ?? '';
    final dong = item['dong'] ?? '';
    final latestPrice = item['latestPrice'];
    final buildYear = item['buildYear'];
    final pyeong = item['pyeong'];
    final memo = item['memo'] ?? '';
    final alertEnabled = item['alertEnabled'] ?? false;
    final thresholdPrice = item['thresholdPrice'];
    final createdAt = item['createdAt'] ?? '';

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () async {
          final result = await Navigator.push(
            context,
            MaterialPageRoute(
              builder: (context) => WatchlistDetailScreen(watchlist: item),
            ),
          );
          if (result == true) {
            _loadWatchlist();
          }
        },
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          apartmentName,
                          style: const TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Row(
                          children: [
                            Icon(Icons.location_on, size: 16, color: Colors.grey[600]),
                            const SizedBox(width: 4),
                            Expanded(
                              child: Text(
                                dong.isNotEmpty ? '$region $dong' : region,
                                style: TextStyle(
                                  fontSize: 14,
                                  color: Colors.grey[600],
                                ),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      IconButton(
                        icon: const Icon(Icons.edit_outlined, color: Colors.blue),
                        onPressed: () async {
                          final result = await Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (context) => WatchlistDetailScreen(watchlist: item),
                            ),
                          );
                          if (result == true) {
                            _loadWatchlist();
                          }
                        },
                        tooltip: '수정',
                      ),
                      IconButton(
                        icon: const Icon(Icons.delete_outline, color: Colors.red),
                        onPressed: () => _showDeleteDialog(item['_id'], apartmentName),
                        tooltip: '삭제',
                      ),
                    ],
                  ),
                ],
              ),

              // 확장 정보: 최근가, 준공년도, 평수
              if (latestPrice != null || buildYear != null || pyeong != null) ...[
                const SizedBox(height: 12),
                const Divider(height: 1),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 16,
                  runSpacing: 8,
                  children: [
                    if (latestPrice != null)
                      _buildInfoChip(
                        Icons.attach_money,
                        '${_formatPrice(latestPrice)}',
                        Theme.of(context).primaryColor,
                      ),
                    if (pyeong != null)
                      _buildInfoChip(
                        Icons.straighten,
                        '$pyeong평',
                        Colors.teal,
                      ),
                    if (buildYear != null)
                      _buildInfoChip(
                        Icons.calendar_today,
                        '${buildYear}년',
                        Colors.orange,
                      ),
                  ],
                ),
              ],

              // 알림 설정
              if (thresholdPrice != null && thresholdPrice > 0) ...[
                const SizedBox(height: 8),
                Row(
                  children: [
                    Icon(
                      alertEnabled ? Icons.notifications_active : Icons.notifications_off,
                      size: 16,
                      color: alertEnabled ? Theme.of(context).primaryColor : Colors.grey,
                    ),
                    const SizedBox(width: 8),
                    Text(
                      '알림 설정가: ${thresholdPrice}만원',
                      style: TextStyle(
                        fontSize: 14,
                        color: alertEnabled ? Theme.of(context).primaryColor : Colors.grey[600],
                        fontWeight: alertEnabled ? FontWeight.w600 : FontWeight.normal,
                      ),
                    ),
                  ],
                ),
              ],

              // 메모 미리보기
              if (memo.isNotEmpty) ...[
                const SizedBox(height: 8),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: Colors.amber.withAlpha(20),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.note, size: 14, color: Colors.amber[700]),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          memo,
                          style: TextStyle(
                            fontSize: 13,
                            color: Colors.amber[900],
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                ),
              ],

              const SizedBox(height: 8),
              Text(
                '등록일: ${_formatDate(createdAt)}',
                style: TextStyle(
                  fontSize: 12,
                  color: Colors.grey[500],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildInfoChip(IconData icon, String text, Color color) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 14, color: color),
        const SizedBox(width: 4),
        Text(
          text,
          style: TextStyle(
            fontSize: 13,
            color: color,
            fontWeight: FontWeight.w600,
          ),
        ),
      ],
    );
  }

  String _formatPrice(dynamic price) {
    if (price == null) return '-';
    final numPrice = (price is int) ? price.toDouble() : (price as num).toDouble();
    if (numPrice >= 10000) {
      final eok = numPrice / 10000;
      return '${eok.toStringAsFixed(1)}억원';
    }
    return '${numPrice.toInt()}만원';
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
