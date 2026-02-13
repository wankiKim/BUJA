import 'package:flutter/material.dart';
import '../../services/api_service.dart';

class CompareScreen extends StatefulWidget {
  const CompareScreen({super.key});

  @override
  State<CompareScreen> createState() => _CompareScreenState();
}

class _CompareScreenState extends State<CompareScreen> {
  final _apiService = ApiService();

  // 비교 대상 2개 (최대)
  Map<String, dynamic>? _apt1;
  Map<String, dynamic>? _apt2;
  bool _isLoadingA = false;
  bool _isLoadingB = false;
  final _searchControllerA = TextEditingController();
  final _searchControllerB = TextEditingController();

  Future<void> _searchAndSet(int slot, String query) async {
    if (query.trim().isEmpty) return;

    setState(() {
      if (slot == 0) _isLoadingA = true;
      if (slot == 1) _isLoadingB = true;
    });

    try {
      final result = await _apiService.analyzeApartment(query: query);
      if (result['success'] == true && result['data'] != null) {
        setState(() {
          if (slot == 0) _apt1 = result['data'];
          if (slot == 1) _apt2 = result['data'];
        });
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(result['message'] ?? '검색 결과가 없습니다.')),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('분석 중 오류가 발생했습니다.')),
        );
      }
    } finally {
      setState(() {
        if (slot == 0) _isLoadingA = false;
        if (slot == 1) _isLoadingB = false;
      });
    }
  }

  @override
  void dispose() {
    _searchControllerA.dispose();
    _searchControllerB.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('아파트 비교')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            // 검색 영역 A
            _buildSearchField(
              controller: _searchControllerA,
              label: '아파트 A',
              isLoading: _isLoadingA,
              onSearch: (q) => _searchAndSet(0, q),
            ),
            const SizedBox(height: 12),
            // 검색 영역 B
            _buildSearchField(
              controller: _searchControllerB,
              label: '아파트 B',
              isLoading: _isLoadingB,
              onSearch: (q) => _searchAndSet(1, q),
            ),
            const SizedBox(height: 24),

            if (_apt1 != null || _apt2 != null) ...[
              _buildComparisonTable(),
            ] else
              Padding(
                padding: const EdgeInsets.only(top: 60),
                child: Column(
                  children: [
                    Icon(Icons.compare_arrows, size: 64, color: Colors.grey[300]),
                    const SizedBox(height: 16),
                    Text(
                      '비교할 아파트 2개를 검색해주세요',
                      style: TextStyle(fontSize: 16, color: Colors.grey[600]),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildSearchField({
    required TextEditingController controller,
    required String label,
    required bool isLoading,
    required Function(String) onSearch,
  }) {
    return TextField(
      controller: controller,
      decoration: InputDecoration(
        labelText: label,
        hintText: '예: 잠실 엘스 84',
        border: const OutlineInputBorder(),
        suffixIcon: isLoading
            ? const Padding(
                padding: EdgeInsets.all(12),
                child: SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)),
              )
            : IconButton(
                icon: const Icon(Icons.search),
                onPressed: () => onSearch(controller.text),
              ),
      ),
      onSubmitted: onSearch,
    );
  }

  Widget _buildComparisonTable() {
    final rows = <_CompareRow>[
      _CompareRow('아파트명', _getVal(_apt1, 'apartment_name'), _getVal(_apt2, 'apartment_name')),
      _CompareRow('지역', _getVal(_apt1, 'region'), _getVal(_apt2, 'region')),
      _CompareRow('면적', _getArea(_apt1), _getArea(_apt2)),
      _CompareRow('최근 거래가', _getRecentPrice(_apt1), _getRecentPrice(_apt2)),
      _CompareRow('평균 거래가', _getStatVal(_apt1, 'avg_price'), _getStatVal(_apt2, 'avg_price')),
      _CompareRow('최고 거래가', _getStatVal(_apt1, 'max_price'), _getStatVal(_apt2, 'max_price')),
      _CompareRow('거래 건수', _getTradeCount(_apt1), _getTradeCount(_apt2)),
      _CompareRow('투자점수', _getScore(_apt1), _getScore(_apt2)),
    ];

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Table(
          columnWidths: const {
            0: FlexColumnWidth(1.2),
            1: FlexColumnWidth(1.5),
            2: FlexColumnWidth(1.5),
          },
          border: TableBorder.all(color: Colors.grey.shade200),
          children: [
            TableRow(
              decoration: BoxDecoration(color: Theme.of(context).primaryColor.withAlpha(20)),
              children: [
                _cell('항목', bold: true),
                _cell('아파트 A', bold: true),
                _cell('아파트 B', bold: true),
              ],
            ),
            ...rows.map((r) => TableRow(
                  children: [
                    _cell(r.label),
                    _cell(r.valueA),
                    _cell(r.valueB),
                  ],
                )),
          ],
        ),
      ),
    );
  }

  Widget _cell(String text, {bool bold = false}) {
    return Padding(
      padding: const EdgeInsets.all(10),
      child: Text(
        text,
        style: TextStyle(
          fontWeight: bold ? FontWeight.w600 : FontWeight.normal,
          fontSize: 13,
        ),
      ),
    );
  }

  String _getVal(Map<String, dynamic>? apt, String key) {
    if (apt == null) return '-';
    return apt[key]?.toString() ?? '-';
  }

  String _getArea(Map<String, dynamic>? apt) {
    if (apt == null) return '-';
    final mainArea = apt['main_area'];
    if (mainArea is num) {
      return '${mainArea}m\u00B2 (${(mainArea * 0.3025).round()}평)';
    }
    final areas = apt['available_areas'];
    if (areas is List && areas.isNotEmpty) {
      final first = areas[0];
      return '${first['area'] ?? ''}m\u00B2 (${first['pyeong'] ?? ''}평)';
    }
    return '-';
  }

  String _getRecentPrice(Map<String, dynamic>? apt) {
    if (apt == null) return '-';
    final trades = apt['recent_trades'];
    if (trades is List && trades.isNotEmpty) {
      final price = trades.last['price'];
      if (price is num) {
        if (price > 10000) {
          return '${(price / 10000).toStringAsFixed(1)}억';
        }
        return '${price.toStringAsFixed(1)}억';
      }
    }
    return '-';
  }

  String _getStatVal(Map<String, dynamic>? apt, String key) {
    if (apt == null) return '-';
    final stats = apt['statistics'];
    if (stats is Map) {
      final val = stats[key];
      if (val is num) return '${val.toStringAsFixed(1)}억';
    }
    return '-';
  }

  String _getTradeCount(Map<String, dynamic>? apt) {
    if (apt == null) return '-';
    final total = apt['total_count'];
    if (total is num) return '$total건';
    final trades = apt['recent_trades'];
    if (trades is List) return '${trades.length}건';
    return '-';
  }

  String _getScore(Map<String, dynamic>? apt) {
    if (apt == null) return '-';
    final score = apt['investment_score'];
    if (score is num) return '$score점';
    return '-';
  }
}

class _CompareRow {
  final String label;
  final String valueA;
  final String valueB;
  _CompareRow(this.label, this.valueA, this.valueB);
}
