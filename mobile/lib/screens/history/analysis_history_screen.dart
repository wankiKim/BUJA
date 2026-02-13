import 'package:flutter/material.dart';
import '../../services/api_service.dart';
import '../analysis/analysis_result_screen.dart';

class AnalysisHistoryScreen extends StatefulWidget {
  const AnalysisHistoryScreen({super.key});

  @override
  State<AnalysisHistoryScreen> createState() => _AnalysisHistoryScreenState();
}

class _AnalysisHistoryScreenState extends State<AnalysisHistoryScreen> {
  final _apiService = ApiService();
  List<dynamic> _searches = [];
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadHistory();
  }

  Future<void> _loadHistory() async {
    setState(() => _isLoading = true);
    try {
      final searches = await _apiService.getRecentSearches(limit: 50);
      setState(() { _searches = searches; _isLoading = false; });
    } catch (e) {
      setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('분석 이력'),
        actions: [
          if (_searches.isNotEmpty)
            IconButton(
              icon: const Icon(Icons.delete_sweep),
              tooltip: '전체 삭제',
              onPressed: () async {
                final confirm = await showDialog<bool>(
                  context: context,
                  builder: (ctx) => AlertDialog(
                    title: const Text('이력 전체 삭제'),
                    content: const Text('모든 검색 이력을 삭제하시겠습니까?'),
                    actions: [
                      TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('취소')),
                      TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('삭제')),
                    ],
                  ),
                );
                if (confirm == true) {
                  await _apiService.clearRecentSearches();
                  _loadHistory();
                }
              },
            ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _searches.isEmpty
              ? Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(Icons.history, size: 64, color: Colors.grey[300]),
                      const SizedBox(height: 16),
                      Text('분석 이력이 없습니다', style: TextStyle(fontSize: 16, color: Colors.grey[600])),
                    ],
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _loadHistory,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: _searches.length,
                    separatorBuilder: (_, __) => const Divider(height: 1),
                    itemBuilder: (context, index) {
                      final item = _searches[index];
                      final query = item['query'] ?? '';
                      final aptName = item['apartmentName'] ?? '';
                      final region = item['region'] ?? '';
                      final createdAt = item['createdAt'] ?? '';

                      return ListTile(
                        leading: CircleAvatar(
                          backgroundColor: Colors.blue.withAlpha(25),
                          child: const Icon(Icons.apartment, color: Colors.blue),
                        ),
                        title: Text(aptName.isNotEmpty ? aptName : query, style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text(region.isNotEmpty ? region : query),
                        trailing: Text(_formatDate(createdAt), style: TextStyle(fontSize: 12, color: Colors.grey[500])),
                        onTap: () {
                          final searchQuery = aptName.isNotEmpty ? aptName : query;
                          if (searchQuery.isEmpty) return;
                          _reAnalyze(searchQuery);
                        },
                      );
                    },
                  ),
                ),
    );
  }

  Future<void> _reAnalyze(String searchQuery) async {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (_) => const Center(child: CircularProgressIndicator()),
    );

    try {
      final result = await _apiService.analyzeApartment(query: searchQuery);
      if (!mounted) return;
      Navigator.pop(context); // 로딩 닫기

      if (result['success'] == true && result['data'] != null) {
        final data = result['data'];
        if (data['available_areas'] != null && data['apartment_name'] == null) {
          if (!mounted) return;
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('여러 아파트가 검색되었습니다. 검색 탭에서 선택해주세요.')),
          );
        } else {
          if (!mounted) return;
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => AnalysisResultScreen(result: data),
            ),
          );
        }
      } else {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(result['message'] ?? '분석 결과를 불러올 수 없습니다.')),
        );
      }
    } catch (e) {
      if (!mounted) return;
      Navigator.pop(context); // 로딩 닫기
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('분석 중 오류가 발생했습니다.')),
      );
    }
  }

  String _formatDate(String dateStr) {
    try {
      final date = DateTime.parse(dateStr);
      final now = DateTime.now();
      final diff = now.difference(date);
      if (diff.inMinutes < 60) return '${diff.inMinutes}분 전';
      if (diff.inHours < 24) return '${diff.inHours}시간 전';
      if (diff.inDays < 7) return '${diff.inDays}일 전';
      return '${date.month}/${date.day}';
    } catch (e) {
      return '';
    }
  }
}
