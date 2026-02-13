import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:dio/dio.dart';
import '../../services/api_service.dart';
import '../../providers/subscription_provider.dart';
import '../analysis/analysis_result_screen.dart';
import '../subscription/subscription_screen.dart';

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _searchController = TextEditingController();
  final _apiService = ApiService();

  bool _isLoading = false;
  List<Map<String, dynamic>> _recentSearches = [];
  List<Map<String, dynamic>> _popularSearches = [];
  bool _isLoadingSearches = true;

  @override
  void initState() {
    super.initState();
    _loadSearchData();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadSearchData() async {
    setState(() => _isLoadingSearches = true);

    try {
      final results = await Future.wait([
        _apiService.getPopularSearches(limit: 10, days: 7),
        _apiService.getRecentSearches(limit: 10).catchError((_) => <dynamic>[]),
      ]);

      setState(() {
        _popularSearches = List<Map<String, dynamic>>.from(results[0]);
        _recentSearches = List<Map<String, dynamic>>.from(results[1]);
        _isLoadingSearches = false;
      });
    } catch (e) {
      setState(() => _isLoadingSearches = false);
    }
  }

  Future<void> _clearRecentSearches() async {
    try {
      await _apiService.clearRecentSearches();
      setState(() => _recentSearches.clear());
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('검색 기록 삭제 실패')),
        );
      }
    }
  }

  Future<void> _performSearch({String? selectedApartment}) async {
    final query = selectedApartment ?? _searchController.text.trim();
    if (query.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('검색어를 입력해주세요')),
      );
      return;
    }

    // 검색 후 키보드 닫기
    FocusScope.of(context).unfocus();

    setState(() => _isLoading = true);

    try {
      final result = await _apiService.analyzeApartment(query: query);

      // 다중 아파트 선택 필요 시 다이얼로그 표시
      if (result['selection_required'] == true) {
        setState(() => _isLoading = false);
        if (mounted) {
          _showApartmentSelectionDialog(
            result['available_apartments'] as List,
            result['message'] as String? ?? '아파트를 선택해주세요',
          );
        }
        return;
      }

      // 검색 성공 시 구독 카운트 증가 & 검색 목록 새로고침
      if (mounted) {
        context.read<SubscriptionProvider>().incrementUsage();
      }
      _loadSearchData();

      if (mounted) {
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (context) => AnalysisResultScreen(result: result['data']),
          ),
        );
      }
    } on DioException catch (e) {
      if (mounted) {
        final statusCode = e.response?.statusCode;
        final data = e.response?.data;
        final errorCode = data is Map ? data['errorCode'] : null;

        if (statusCode == 429 && errorCode == 'QUOTA_EXCEEDED') {
          _showQuotaExceededDialog();
        } else {
          String errorMessage = '검색 중 오류가 발생했습니다';
          if (data is Map && data['message'] != null) {
            errorMessage = data['message'];
          }
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(errorMessage), duration: const Duration(seconds: 4)),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('검색 중 오류가 발생했습니다'),
            duration: Duration(seconds: 4),
          ),
        );
      }
    } finally {
      setState(() => _isLoading = false);
    }
  }

  void _showQuotaExceededDialog() {
    final subProvider = context.read<SubscriptionProvider>();
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Row(
          children: [
            Icon(Icons.warning_amber_rounded, color: Colors.orange),
            SizedBox(width: 8),
            Text('검색 한도 초과'),
          ],
        ),
        content: Text(
          '오늘의 검색 한도(${subProvider.dailyLimit}회)를 모두 사용했습니다.\n'
          '더 많은 검색을 원하시면 구독을 업그레이드하세요.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('닫기'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(ctx);
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const SubscriptionScreen()),
              );
            },
            child: const Text('업그레이드'),
          ),
        ],
      ),
    );
  }

  void _searchFromText(String text) {
    _searchController.text = text;
    _performSearch();
  }

  // 아파트 선택 다이얼로그
  void _showApartmentSelectionDialog(List apartments, String message) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) {
        return DraggableScrollableSheet(
          initialChildSize: 0.6,
          minChildSize: 0.4,
          maxChildSize: 0.9,
          expand: false,
          builder: (context, scrollController) {
            return Column(
              children: [
                // 핸들 바
                Container(
                  margin: const EdgeInsets.only(top: 12),
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: Colors.grey[300],
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
                // 헤더
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(Icons.apartment, color: Theme.of(context).primaryColor),
                          const SizedBox(width: 8),
                          const Text(
                            '아파트 선택',
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(
                        message,
                        style: TextStyle(
                          fontSize: 14,
                          color: Colors.grey[600],
                        ),
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1),
                // 아파트 목록
                Expanded(
                  child: ListView.builder(
                    controller: scrollController,
                    itemCount: apartments.length,
                    itemBuilder: (context, index) {
                      final apt = apartments[index];
                      final name = apt['name'] ?? '';
                      final dong = apt['dong'] ?? '';
                      final count = apt['count'] ?? 0;
                      final recentPrice = apt['recent_price'] ?? 0;
                      final pyeong = apt['pyeong'] ?? 0;

                      return ListTile(
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 8,
                        ),
                        leading: CircleAvatar(
                          backgroundColor: Theme.of(context).primaryColor.withAlpha(25),
                          child: Text(
                            '${index + 1}',
                            style: TextStyle(
                              color: Theme.of(context).primaryColor,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                        title: Text(
                          name,
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                        subtitle: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const SizedBox(height: 4),
                            Text(dong),
                            const SizedBox(height: 2),
                            Row(
                              children: [
                                Text(
                                  '최근 ${recentPrice}억원',
                                  style: TextStyle(
                                    color: Theme.of(context).primaryColor,
                                    fontWeight: FontWeight.w500,
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  '($pyeong평)',
                                  style: TextStyle(color: Colors.grey[600]),
                                ),
                              ],
                            ),
                          ],
                        ),
                        trailing: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(
                              '$count건',
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            Text(
                              '거래',
                              style: TextStyle(
                                fontSize: 12,
                                color: Colors.grey[600],
                              ),
                            ),
                          ],
                        ),
                        onTap: () {
                          Navigator.pop(context);
                          _searchController.text = '$dong $name';
                          _performSearch(selectedApartment: '$dong $name');
                        },
                      );
                    },
                  ),
                ),
              ],
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final subProvider = context.watch<SubscriptionProvider>();

    return Scaffold(
      appBar: AppBar(
        title: const Text('아파트 검색'),
        elevation: 0,
        actions: [
          // 잔여 검색 횟수 표시
          if (!subProvider.isUnlimited)
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: subProvider.remainingToday > 3
                        ? Colors.green.withAlpha(25)
                        : Colors.red.withAlpha(25),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    '${subProvider.remainingToday}/${subProvider.dailyLimit}회',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                      color: subProvider.remainingToday > 3
                          ? Colors.green[700]
                          : Colors.red[700],
                    ),
                  ),
                ),
              ),
            ),
          IconButton(
            icon: const Icon(Icons.compare_arrows),
            tooltip: '아파트 비교',
            onPressed: () => Navigator.pushNamed(context, '/compare'),
          ),
          IconButton(
            icon: const Icon(Icons.notifications_outlined),
            tooltip: '알림',
            onPressed: () => Navigator.pushNamed(context, '/notifications'),
          ),
        ],
      ),
      body: Column(
        children: [
          // 검색 입력 영역
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Theme.of(context).primaryColor.withAlpha(13),
              borderRadius: const BorderRadius.only(
                bottomLeft: Radius.circular(24),
                bottomRight: Radius.circular(24),
              ),
            ),
            child: Column(
              children: [
                TextField(
                  controller: _searchController,
                  decoration: InputDecoration(
                    hintText: '아파트명, 지역명을 입력하세요',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: _searchController.text.isNotEmpty
                        ? IconButton(
                            icon: const Icon(Icons.clear),
                            onPressed: () {
                              setState(() {
                                _searchController.clear();
                              });
                            },
                          )
                        : null,
                    filled: true,
                    fillColor: Colors.white,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: BorderSide.none,
                    ),
                  ),
                  onSubmitted: (_) => _performSearch(),
                  onChanged: (value) {
                    setState(() {});
                  },
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: _isLoading ? null : _performSearch,
                    style: ElevatedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    child: _isLoading
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              valueColor:
                                  AlwaysStoppedAnimation<Color>(Colors.white),
                            ),
                          )
                        : const Text(
                            'AI 투자분석 시작',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                  ),
                ),
              ],
            ),
          ),

          // 검색 결과 및 추천
          Expanded(
            child: _isLoadingSearches
                ? const Center(child: CircularProgressIndicator())
                : RefreshIndicator(
                    onRefresh: _loadSearchData,
                    child: ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        // 최근 검색어
                        if (_recentSearches.isNotEmpty) ...[
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                '최근 검색',
                                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                                      fontWeight: FontWeight.bold,
                                    ),
                              ),
                              TextButton(
                                onPressed: _clearRecentSearches,
                                child: const Text('전체 삭제'),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: _recentSearches.map((search) {
                              final query = search['query'] ?? '';
                              return InkWell(
                                onTap: () => _searchFromText(query),
                                child: Chip(
                                  label: Text(query),
                                  avatar: const Icon(Icons.history, size: 16),
                                ),
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 24),
                        ],

                        // 인기 검색어
                        Text(
                          '인기 검색',
                          style: Theme.of(context).textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.bold,
                              ),
                        ),
                        const SizedBox(height: 12),
                        if (_popularSearches.isEmpty)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 16),
                            child: Center(
                              child: Text(
                                '인기 검색어가 없습니다',
                                style: TextStyle(color: Colors.grey[500]),
                              ),
                            ),
                          )
                        else
                          ..._popularSearches.asMap().entries.map((entry) {
                            final index = entry.key;
                            final search = entry.value;
                            final query = search['query'] ?? '';
                            final count = search['count'] ?? 0;
                            return ListTile(
                              leading: Container(
                                width: 28,
                                height: 28,
                                decoration: BoxDecoration(
                                  color: index < 3
                                      ? Theme.of(context).primaryColor
                                      : Colors.grey[300],
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Center(
                                  child: Text(
                                    '${index + 1}',
                                    style: TextStyle(
                                      color: index < 3 ? Colors.white : Colors.black87,
                                      fontWeight: FontWeight.bold,
                                      fontSize: 12,
                                    ),
                                  ),
                                ),
                              ),
                              title: Text(query),
                              trailing: Text(
                                '$count회',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: Colors.grey[600],
                                ),
                              ),
                              onTap: () => _searchFromText(query),
                            );
                          }),

                        const SizedBox(height: 24),

                        // 검색 팁
                        Container(
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: Colors.blue.shade50,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Icon(Icons.lightbulb_outline, color: Colors.blue[700]),
                                  const SizedBox(width: 8),
                                  Text(
                                    '검색 팁',
                                    style: TextStyle(
                                      fontWeight: FontWeight.bold,
                                      color: Colors.blue[700],
                                      fontSize: 16,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 12),
                              _buildTipItem('아파트명 + 지역명으로 검색해보세요'),
                              _buildTipItem('전체 주소보다는 핵심 키워드만 입력하세요'),
                              _buildTipItem('AI가 실시간 부동산 데이터를 분석합니다'),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildTipItem(String text) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('• ', style: TextStyle(color: Colors.blue[700])),
          Expanded(
            child: Text(
              text,
              style: TextStyle(color: Colors.blue[900]),
            ),
          ),
        ],
      ),
    );
  }
}
