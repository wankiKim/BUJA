import 'package:flutter/material.dart';
import 'package:fl_chart/fl_chart.dart';
import '../../services/api_service.dart';
import '../../utils/share_utils.dart';
import '../map/map_view_screen.dart';

class AnalysisResultScreen extends StatefulWidget {
  final Map<String, dynamic> result;

  const AnalysisResultScreen({
    super.key,
    required this.result,
  });

  @override
  State<AnalysisResultScreen> createState() => _AnalysisResultScreenState();
}

class _AnalysisResultScreenState extends State<AnalysisResultScreen>
    with SingleTickerProviderStateMixin {
  final _apiService = ApiService();
  bool _isSavingToWatchlist = false;
  bool _isWatching = false;
  List<String> _chartMonths = []; // 차트 X축 월 리스트
  late TabController _tabController;

  // 평형 셀렉터 상태
  int? _selectedArea; // null = "전체", 값 = 특정 평형(㎡)
  List<Map<String, dynamic>> _availableAreas = [];
  List<Map<String, dynamic>> _areaComparison = [];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    _initAreaSelector();
    _checkWatchlistStatus();
  }

  void _initAreaSelector() {
    final availableAreas = widget.result['available_areas'] as List? ?? [];
    final areaComparison = widget.result['area_comparison'] as List? ?? [];
    final mainArea = widget.result['main_area'];

    _availableAreas = availableAreas
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    _areaComparison = areaComparison
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();

    // 평형이 2개 이상이면 main_area를 기본 선택
    if (_availableAreas.length >= 2 && mainArea != null) {
      _selectedArea = mainArea is num ? mainArea.toInt() : null;
    }
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  // 선택된 평형의 area_comparison 데이터 반환
  Map<String, dynamic>? _getSelectedAreaData() {
    if (_selectedArea == null) return null;
    try {
      return _areaComparison.firstWhere(
        (a) => (a['area'] as num).toInt() == _selectedArea,
      );
    } catch (_) {
      return null;
    }
  }

  // 거래 리스트에서 통계 재계산
  Map<String, dynamic> _calculateStatsFromTrades(List trades) {
    if (trades.isEmpty) {
      return {'avg_price': 0.0, 'max_price': 0.0, 'min_price': 0.0, 'total_trades': 0, 'unit': '억원'};
    }
    final prices = trades
        .where((t) => t['price'] != null && t['price'] > 0)
        .map<double>((t) => (t['price'] as num).toDouble())
        .toList();
    if (prices.isEmpty) {
      return {'avg_price': 0.0, 'max_price': 0.0, 'min_price': 0.0, 'total_trades': 0, 'unit': '억원'};
    }
    final avg = prices.reduce((a, b) => a + b) / prices.length;
    final max = prices.reduce((a, b) => a > b ? a : b);
    final min = prices.reduce((a, b) => a < b ? a : b);
    return {
      'avg_price': (avg / 10000 * 10).roundToDouble() / 10,
      'max_price': (max / 10000 * 10).roundToDouble() / 10,
      'min_price': (min / 10000 * 10).roundToDouble() / 10,
      'total_trades': prices.length,
      'unit': '억원',
    };
  }

  // 거래 리스트에서 시세 예측 재계산 (간단 선형 회귀)
  Map<String, dynamic>? _calculatePredictionFromTrades(List trades) {
    final validTrades = trades
        .where((t) => t['price'] != null && t['price'] > 0 && t['date'] != null)
        .toList();
    if (validTrades.length < 3) return null;

    // 날짜순 정렬
    validTrades.sort((a, b) =>
        (a['date'] as String).compareTo(b['date'] as String));

    // 최근 거래 기준 예측
    final recentPrices = validTrades
        .map<double>((t) => (t['price'] as num).toDouble() / 10000)
        .toList();
    final avg = recentPrices.reduce((a, b) => a + b) / recentPrices.length;
    final max = recentPrices.reduce((a, b) => a > b ? a : b);
    final min = recentPrices.reduce((a, b) => a < b ? a : b);

    // 추세 판단 (전반부 vs 후반부)
    final half = recentPrices.length ~/ 2;
    final firstHalf = recentPrices.sublist(0, half);
    final secondHalf = recentPrices.sublist(half);
    final firstAvg = firstHalf.reduce((a, b) => a + b) / firstHalf.length;
    final secondAvg = secondHalf.reduce((a, b) => a + b) / secondHalf.length;
    final changeRate = ((secondAvg - firstAvg) / firstAvg * 100);

    String trend;
    if (changeRate > 2) {
      trend = '상승';
    } else if (changeRate < -2) {
      trend = '하락';
    } else {
      trend = '보합';
    }

    String confidence;
    if (validTrades.length >= 10) {
      confidence = '높음';
    } else if (validTrades.length >= 5) {
      confidence = '보통';
    } else {
      confidence = '낮음';
    }

    final predicted = (avg * 10).roundToDouble() / 10;
    final minPredicted = (min * 10).roundToDouble() / 10;
    final maxPredicted = (max * 10).roundToDouble() / 10;

    return {
      'predicted_price': predicted,
      'min_predicted': minPredicted,
      'max_predicted': maxPredicted,
      'trend': trend,
      'confidence': confidence,
      'recent_trade_count': validTrades.length,
    };
  }

  // 현재 선택에 맞는 통계 데이터
  Map<String, dynamic> get _activeStats {
    if (_selectedArea == null) return widget.result['statistics'] ?? {};
    final areaData = _getSelectedAreaData();
    if (areaData == null) return widget.result['statistics'] ?? {};
    final trades = areaData['recent_trades'] as List? ?? [];
    return _calculateStatsFromTrades(trades);
  }

  // 현재 선택에 맞는 시세 예측
  Map<String, dynamic>? get _activePrediction {
    if (_selectedArea == null) return widget.result['price_prediction'];
    final areaData = _getSelectedAreaData();
    if (areaData == null) return widget.result['price_prediction'];
    final trades = areaData['recent_trades'] as List? ?? [];
    return _calculatePredictionFromTrades(trades);
  }

  // 현재 선택에 맞는 최근 거래 내역
  List get _activeRecentTrades {
    if (_selectedArea == null) return widget.result['recent_trades'] as List? ?? [];
    final areaData = _getSelectedAreaData();
    if (areaData == null) return widget.result['recent_trades'] as List? ?? [];
    return areaData['recent_trades'] as List? ?? [];
  }

  // 평형 셀렉터 위젯
  Widget _buildAreaSelector() {
    if (_availableAreas.length < 2) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _buildSectionTitle('평형 선택'),
        const SizedBox(height: 8),
        SizedBox(
          height: 42,
          child: ListView(
            scrollDirection: Axis.horizontal,
            children: [
              // "전체" 칩
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: const Text('전체'),
                  selected: _selectedArea == null,
                  onSelected: (_) {
                    setState(() => _selectedArea = null);
                  },
                ),
              ),
              // 각 평형 칩
              ..._availableAreas.map((area) {
                final areaM2 = (area['area'] as num).toInt();
                final pyeong = (area['pyeong'] as num).toInt();
                final count = (area['count'] as num).toInt();
                final isSelected = _selectedArea == areaM2;
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text('${pyeong}평(${areaM2}㎡) ${count}건'),
                    selected: isSelected,
                    onSelected: (_) {
                      setState(() => _selectedArea = areaM2);
                    },
                  ),
                );
              }),
            ],
          ),
        ),
        const SizedBox(height: 24),
      ],
    );
  }

  Future<void> _checkWatchlistStatus() async {
    try {
      final result = await _apiService.checkWatchlist(
        apartmentName: widget.result['apartment_name'] ?? '',
        region: widget.result['region'] ?? '',
      );
      if (mounted) {
        setState(() {
          _isWatching = result['isWatching'] ?? false;
        });
      }
    } catch (e) {
      // 체크 실패 시 무시
    }
  }

  Future<void> _addToWatchlist() async {
    if (_isWatching) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('이미 관심단지에 등록되어 있습니다')),
      );
      return;
    }

    setState(() {
      _isSavingToWatchlist = true;
    });

    try {
      // 확장 필드 추출
      final recentTrades = widget.result['recent_trades'] as List? ?? [];

      String? dong;
      double? latestPrice;
      String? latestDealDate;
      int? buildYear;
      int? area;
      int? pyeong;

      // 최근 거래에서 dong, area 추출
      if (recentTrades.isNotEmpty) {
        final latest = recentTrades.first;
        dong = latest['dong']?.toString();
        area = latest['area'] is num ? (latest['area'] as num).toInt() : null;
        latestDealDate = latest['date']?.toString();
        latestPrice = latest['price'] is num
            ? (latest['price'] as num).toDouble()
            : null;
      }

      // buildYear, pyeong은 result에서 직접 추출
      buildYear = widget.result['build_year'] is num
          ? (widget.result['build_year'] as num).toInt()
          : null;
      pyeong = area != null ? (area * 0.3025).round() : null;

      await _apiService.addWatchlist(
        apartmentName: widget.result['apartment_name'] ?? '',
        region: widget.result['region'] ?? '',
        dong: dong,
        area: area,
        pyeong: pyeong,
        buildYear: buildYear,
        latestPrice: latestPrice,
        latestDealDate: latestDealDate,
      );

      if (mounted) {
        setState(() => _isWatching = true);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('관심단지에 추가되었습니다')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('추가 실패: $e')),
        );
      }
    } finally {
      setState(() {
        _isSavingToWatchlist = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final stats = _activeStats;
    final aiReport = widget.result['ai_report'] ?? '';
    final investmentScore = widget.result['investment_score'] ?? 0;
    final recentTrades = _activeRecentTrades;
    final prediction = _activePrediction;

    return Scaffold(
      appBar: AppBar(
        title: Text(widget.result['apartment_name'] ?? '분석 결과'),
        actions: [
          // 지도 보기
          IconButton(
            icon: const Icon(Icons.map_outlined),
            tooltip: '지도 보기',
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => MapViewScreen(
                    apartmentName: widget.result['apartment_name'],
                    region: widget.result['region'],
                    latitude: widget.result['latitude'] is num
                        ? (widget.result['latitude'] as num).toDouble()
                        : null,
                    longitude: widget.result['longitude'] is num
                        ? (widget.result['longitude'] as num).toDouble()
                        : null,
                  ),
                ),
              );
            },
          ),
          // 공유
          ShareButton(
            apartmentName: widget.result['apartment_name'] ?? '',
            region: widget.result['region'] ?? '',
            latestPrice: '${(_activeStats['avg_price'] ?? 0).toStringAsFixed(1)}${_activeStats['unit'] ?? '억원'}',
            aiSummary: (widget.result['ai_report'] as String?)?.substring(0, (widget.result['ai_report'] as String? ?? '').length.clamp(0, 200)),
          ),
          // 관심단지
          IconButton(
            icon: _isSavingToWatchlist
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : Icon(
                    _isWatching ? Icons.favorite : Icons.favorite_border,
                    color: _isWatching ? Colors.red : null,
                  ),
            onPressed: _isSavingToWatchlist ? null : _addToWatchlist,
            tooltip: _isWatching ? '이미 등록됨' : '관심단지 추가',
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // 투자 점수 카드
          Card(
            elevation: 4,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
            ),
            child: Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                gradient: LinearGradient(
                  colors: [
                    Theme.of(context).primaryColor,
                    Theme.of(context).primaryColor.withAlpha(179),
                  ],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
              ),
              child: Column(
                children: [
                  const Text(
                    'AI 투자 점수',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    '$investmentScore',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 64,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const Text(
                    '/ 100',
                    style: TextStyle(
                      color: Colors.white70,
                      fontSize: 20,
                    ),
                  ),
                  const SizedBox(height: 16),
                  _getScoreDescription(investmentScore),
                ],
              ),
            ),
          ),
          const SizedBox(height: 24),

          // 평형 셀렉터 (2개 이상일 때만 표시)
          _buildAreaSelector(),

          // 통계 정보
          _buildSectionTitle('주요 통계'),
          const SizedBox(height: 12),
          _buildStatCard('평균 거래가', '${(stats['avg_price'] ?? 0).toStringAsFixed(1)}${stats['unit'] ?? '억원'}'),
          _buildStatCard('최고가', '${(stats['max_price'] ?? 0).toStringAsFixed(1)}${stats['unit'] ?? '억원'}'),
          _buildStatCard('최저가', '${(stats['min_price'] ?? 0).toStringAsFixed(1)}${stats['unit'] ?? '억원'}'),
          _buildStatCard('총 거래 건수', '${stats['total_trades'] ?? 0}건'),
          const SizedBox(height: 24),

          // 예상 시세 (prediction이 있을 때만)
          if (prediction != null) ...[
            _buildSectionTitle('예상 현재 시세'),
            const SizedBox(height: 12),
            _buildPricePredictionCard(prediction),
            const SizedBox(height: 24),
          ],

          // 평당 시세 비교 (전체 모드일 때만 원본 데이터 표시)
          if (_selectedArea == null && widget.result['price_comparison'] != null) ...[
            _buildSectionTitle('평당 시세 비교'),
            const SizedBox(height: 12),
            _buildPriceComparisonCard(widget.result['price_comparison']),
            const SizedBox(height: 24),
          ],

          // 정책 및 시장 뉴스 (policy_news가 있을 때만)
          if (widget.result['policy_news'] != null) ...[
            _buildSectionTitle('정책 및 시장 동향'),
            const SizedBox(height: 12),
            _buildPolicyNewsSection(widget.result['policy_news']),
            const SizedBox(height: 24),
          ],

          // AI 분석 리포트
          _buildSectionTitle('AI 투자 분석'),
          const SizedBox(height: 12),
          // AI 개별 점수 탭 (ai_details가 있을 때)
          if (widget.result['ai_details'] != null &&
              (widget.result['ai_details'] as List).isNotEmpty) ...[
            _buildAIDetailsSection(widget.result['ai_details'], aiReport),
          ] else ...[
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.smart_toy, color: Theme.of(context).primaryColor),
                        const SizedBox(width: 8),
                        const Text(
                          'AI 분석 리포트',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Text(
                      aiReport,
                      style: const TextStyle(
                        fontSize: 14,
                        height: 1.6,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
          const SizedBox(height: 24),

          // 최근 거래 내역
          if (recentTrades.isNotEmpty) ...[
            _buildSectionTitle('최근 거래 내역'),
            const SizedBox(height: 12),
            Card(
              child: Column(
                children: recentTrades.take(10).map((trade) {
                  // 날짜 파싱 (date: "2024-12-25" 형식)
                  final dateStr = trade['date']?.toString() ?? '';
                  String dateDisplay = '날짜 없음';

                  if (dateStr.isNotEmpty && !dateStr.contains('null')) {
                    final dateParts = dateStr.split('-');
                    if (dateParts.length >= 3) {
                      dateDisplay = '${dateParts[0]}.${dateParts[1]}.${dateParts[2]}';
                    } else {
                      dateDisplay = dateStr;
                    }
                  }

                  // 분석 타입에 따라 가격 표시 방식 변경
                  final analysisType = widget.result['analysisType'] ?? 'apartment';
                  final isRegionAnalysis = analysisType == 'region';

                  String priceDisplay;
                  if (isRegionAnalysis) {
                    // 지역 분석: 평당 가격 (만원/평)
                    final pricePerPyeong = trade['pricePerPyeong'] ?? 0;
                    priceDisplay = '${pricePerPyeong.toStringAsFixed(1)}만원/평';
                  } else {
                    // 아파트 분석: 전체 가격 (억원)
                    priceDisplay = '${((trade['price'] ?? 0) / 10000).toStringAsFixed(2)}억원';
                  }

                  return ListTile(
                    leading: CircleAvatar(
                      backgroundColor: Theme.of(context).primaryColor.withAlpha(26),
                      child: Text(
                        '${trade['area'] ?? trade['floor'] ?? '-'}',
                        style: TextStyle(
                          fontSize: 10,
                          color: Theme.of(context).primaryColor,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                    title: Text(
                      priceDisplay,
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    subtitle: Text(
                      '$dateDisplay / ${trade['floor'] ?? '-'}층',
                    ),
                    trailing: _selectedArea != null
                        ? null
                        : Text(
                            '${trade['area'] ?? '-'}㎡',
                            style: TextStyle(
                              color: Colors.grey[600],
                              fontSize: 12,
                            ),
                          ),
                  );
                }).toList(),
              ),
            ),
          ],
          const SizedBox(height: 24),

          // 가격 추이 차트 (탭으로 구분)
          if (recentTrades.length >= 3) ...[
            _buildSectionTitle('차트 분석'),
            const SizedBox(height: 12),
            TabBar(
              controller: _tabController,
              tabs: const [
                Tab(text: '가격 추이'),
                Tab(text: '평형별 추이'),
                Tab(text: '평형별 비교'),
              ],
            ),
            SizedBox(
              height: 400,
              child: TabBarView(
                controller: _tabController,
                children: [
                  // 탭 1: 가격 추이 (선택된 평형 기준)
                  _buildPriceTrendChart(recentTrades),
                  // 탭 2: 평형별 가격 추이
                  _buildAreaTrendChart(widget.result),
                  // 탭 3: 평형별 비교
                  _buildAreaComparisonChart(widget.result),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildSectionTitle(String title) {
    return Text(
      title,
      style: const TextStyle(
        fontSize: 18,
        fontWeight: FontWeight.bold,
      ),
    );
  }

  Widget _buildStatCard(String label, String value) {
    return Card(
      child: ListTile(
        title: Text(label),
        trailing: Text(
          value,
          style: const TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.bold,
          ),
        ),
      ),
    );
  }

  Widget _getScoreDescription(int score) {
    String description;
    Color color;

    if (score >= 80) {
      description = '매우 우수한 투자 가치';
      color = Colors.green;
    } else if (score >= 60) {
      description = '양호한 투자 가치';
      color = Colors.lightGreen;
    } else if (score >= 40) {
      description = '보통 수준의 투자 가치';
      color = Colors.orange;
    } else {
      description = '신중한 검토 필요';
      color = Colors.red;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        description,
        style: const TextStyle(
          color: Colors.white,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }

  List<FlSpot> _generateChartData(List trades, {bool usePerPyeong = false}) {
    // null이나 잘못된 날짜를 가진 거래 제외
    final validTrades = trades.where((trade) {
      final dateStr = trade['date']?.toString() ?? '';
      final priceField = usePerPyeong ? trade['pricePerPyeong'] : trade['price'];
      return dateStr.isNotEmpty &&
             !dateStr.contains('null') &&
             priceField != null &&
             priceField > 0;
    }).toList();

    if (validTrades.isEmpty) {
      _chartMonths = [];
      return [];
    }

    // 월별로 그룹화
    final Map<String, List<num>> monthlyPrices = {};

    for (final trade in validTrades) {
      final dateStr = trade['date']?.toString() ?? '';
      if (dateStr.length >= 7) {
        // "YYYY-MM-DD" -> "YYYY-MM"
        final yearMonth = dateStr.substring(0, 7);
        final price = usePerPyeong
            ? (trade['pricePerPyeong'] ?? 0)
            : (trade['price'] ?? 0);

        if (!monthlyPrices.containsKey(yearMonth)) {
          monthlyPrices[yearMonth] = [];
        }
        monthlyPrices[yearMonth]!.add(price);
      }
    }

    // 월별 평균 계산 및 정렬
    final monthlyAverages = monthlyPrices.entries.map((entry) {
      final avgPrice = entry.value.reduce((a, b) => a + b) / entry.value.length;
      return {
        'month': entry.key,
        'avgPrice': usePerPyeong
            ? avgPrice // 이미 만원/평 단위
            : avgPrice / 10000.0, // 억원 단위로 변환
      };
    }).toList()
      ..sort((a, b) => (a['month'] as String).compareTo(b['month'] as String));

    // 최근 12개월만 표시
    final recentMonths = monthlyAverages.length > 12
        ? monthlyAverages.sublist(monthlyAverages.length - 12)
        : monthlyAverages;

    // 월 리스트 저장 (X축 라벨용)
    _chartMonths = recentMonths.map((m) {
      final month = m['month'] as String;
      return month.substring(5, 7); // "YYYY-MM" -> "MM"
    }).toList();

    // FlSpot 생성
    return recentMonths.asMap().entries.map((entry) {
      return FlSpot(
        entry.key.toDouble(),
        (entry.value['avgPrice'] as num).toDouble(),
      );
    }).toList();
  }

  // 가격 추이 차트
  Widget _buildPriceTrendChart(List recentTrades) {
    // 분석 타입 확인 (지역 분석인지 아파트 분석인지)
    final analysisType = widget.result['analysisType'] ?? 'apartment';
    final isRegionAnalysis = analysisType == 'region';
    final unit = isRegionAnalysis ? '만원/평' : '억원';

    final chartData = _generateChartData(recentTrades, usePerPyeong: isRegionAnalysis);

    if (chartData.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(32),
          child: Text(
            '차트를 표시할 수 있는 데이터가 부족합니다',
            style: TextStyle(color: Colors.grey),
          ),
        ),
      );
    }

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '평균 거래가 추이 ($unit)',
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.bold,
                color: Colors.grey,
              ),
            ),
            const SizedBox(height: 8),
            Expanded(
              child: LineChart(
                LineChartData(
                  gridData: FlGridData(
                    show: true,
                    drawVerticalLine: true,
                    horizontalInterval: 1,
                    verticalInterval: 1,
                  ),
                  titlesData: FlTitlesData(
                    show: true,
                    rightTitles: const AxisTitles(
                      sideTitles: SideTitles(showTitles: false),
                    ),
                    topTitles: const AxisTitles(
                      sideTitles: SideTitles(showTitles: false),
                    ),
                    bottomTitles: AxisTitles(
                      sideTitles: SideTitles(
                        showTitles: true,
                        reservedSize: 30,
                        interval: 1,
                        getTitlesWidget: (double value, TitleMeta meta) {
                          final index = value.toInt();
                          if (index >= 0 && index < _chartMonths.length) {
                            return SideTitleWidget(
                              axisSide: meta.axisSide,
                              child: Text(
                                '${_chartMonths[index]}월',
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            );
                          }
                          return const Text('');
                        },
                      ),
                    ),
                    leftTitles: AxisTitles(
                      sideTitles: SideTitles(
                        showTitles: true,
                        interval: null,
                        reservedSize: 50,
                        getTitlesWidget: (double value, TitleMeta meta) {
                          return Text(
                            isRegionAnalysis
                                ? value.toStringAsFixed(0)
                                : value.toStringAsFixed(1),
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                            ),
                          );
                        },
                      ),
                    ),
                  ),
                  borderData: FlBorderData(
                    show: true,
                    border: Border.all(color: const Color(0xff37434d)),
                  ),
                  minX: 0,
                  maxX: chartData.length - 1.0,
                  minY: chartData.map((spot) => spot.y).reduce((a, b) => a < b ? a : b) * 0.95,
                  maxY: chartData.map((spot) => spot.y).reduce((a, b) => a > b ? a : b) * 1.05,
                  lineBarsData: [
                    LineChartBarData(
                      spots: chartData,
                      isCurved: true,
                      gradient: LinearGradient(
                        colors: [
                          Theme.of(context).primaryColor,
                          Theme.of(context).primaryColor.withAlpha(128),
                        ],
                      ),
                      barWidth: 3,
                      isStrokeCapRound: true,
                      dotData: const FlDotData(show: true),
                      belowBarData: BarAreaData(
                        show: true,
                        gradient: LinearGradient(
                          colors: [
                            Theme.of(context).primaryColor.withAlpha(77),
                            Theme.of(context).primaryColor.withAlpha(0),
                          ],
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  // 평형별 가격 추이 차트 (멀티 라인 차트)
  Widget _buildAreaTrendChart(Map<String, dynamic> result) {
    final areaComparison = result['area_comparison'] as List? ?? [];

    if (areaComparison.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(32),
          child: Text(
            '평형별 추이 데이터가 없습니다',
            style: TextStyle(color: Colors.grey),
          ),
        ),
      );
    }

    // 색상 팔레트
    final colors = [
      Colors.blue,
      Colors.red,
      Colors.green,
      Colors.orange,
      Colors.purple,
      Colors.teal,
      Colors.pink,
      Colors.brown,
    ];

    // 각 평형별로 라인 데이터 생성
    final List<LineChartBarData> linesList = [];
    final List<Map<String, dynamic>> legendItems = [];
    double globalMinY = double.infinity;
    double globalMaxY = double.negativeInfinity;

    for (int i = 0; i < areaComparison.length && i < colors.length; i++) {
      final areaData = areaComparison[i];
      final recentTrades = areaData['recent_trades'] as List? ?? [];

      if (recentTrades.isEmpty) continue;

      // 월별로 그룹화
      final Map<String, List<num>> monthlyPrices = {};

      for (final trade in recentTrades) {
        final dateStr = trade['date']?.toString() ?? '';
        if (dateStr.length >= 7) {
          final yearMonth = dateStr.substring(0, 7);
          final price = (trade['price'] ?? 0) / 10000.0; // 억원 단위

          if (!monthlyPrices.containsKey(yearMonth)) {
            monthlyPrices[yearMonth] = [];
          }
          monthlyPrices[yearMonth]!.add(price);
        }
      }

      // 월별 평균 계산
      final monthlyAverages = monthlyPrices.entries.map((entry) {
        final avgPrice = entry.value.reduce((a, b) => a + b) / entry.value.length;
        return {
          'month': entry.key,
          'avgPrice': avgPrice,
        };
      }).toList()
        ..sort((a, b) => (a['month'] as String).compareTo(b['month'] as String));

      if (monthlyAverages.isEmpty) continue;

      // FlSpot 생성
      final spots = monthlyAverages.asMap().entries.map((entry) {
        final price = (entry.value['avgPrice'] as num).toDouble();
        if (price < globalMinY) globalMinY = price;
        if (price > globalMaxY) globalMaxY = price;
        return FlSpot(entry.key.toDouble(), price);
      }).toList();

      // 라인 추가
      linesList.add(
        LineChartBarData(
          spots: spots,
          isCurved: true,
          color: colors[i],
          barWidth: 2,
          isStrokeCapRound: true,
          dotData: FlDotData(
            show: true,
            getDotPainter: (spot, percent, barData, index) {
              return FlDotCirclePainter(
                radius: 3,
                color: colors[i],
                strokeWidth: 1,
                strokeColor: Colors.white,
              );
            },
          ),
          belowBarData: BarAreaData(show: false),
        ),
      );

      // 범례 아이템 추가
      legendItems.add({
        'pyeong': areaData['pyeong'],
        'area': areaData['area'],
        'color': colors[i],
      });
    }

    if (linesList.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(32),
          child: Text(
            '표시할 데이터가 부족합니다',
            style: TextStyle(color: Colors.grey),
          ),
        ),
      );
    }

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              '평형별 거래가 추이 (억원)',
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.bold,
                color: Colors.grey,
              ),
            ),
            const SizedBox(height: 8),
            // 범례
            Wrap(
              spacing: 12,
              runSpacing: 8,
              children: legendItems.map((item) {
                return Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 16,
                      height: 3,
                      color: item['color'] as Color,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      '${item['pyeong']}평 (${item['area']}㎡)',
                      style: const TextStyle(fontSize: 11),
                    ),
                  ],
                );
              }).toList(),
            ),
            const SizedBox(height: 16),
            Expanded(
              child: LineChart(
                LineChartData(
                  gridData: const FlGridData(
                    show: true,
                    drawVerticalLine: true,
                  ),
                  titlesData: FlTitlesData(
                    show: true,
                    rightTitles: const AxisTitles(
                      sideTitles: SideTitles(showTitles: false),
                    ),
                    topTitles: const AxisTitles(
                      sideTitles: SideTitles(showTitles: false),
                    ),
                    bottomTitles: AxisTitles(
                      sideTitles: SideTitles(
                        showTitles: true,
                        reservedSize: 30,
                        getTitlesWidget: (double value, TitleMeta meta) {
                          final index = value.toInt();
                          if (index % 2 == 0) {
                            return SideTitleWidget(
                              axisSide: meta.axisSide,
                              child: Text(
                                '${index + 1}',
                                style: const TextStyle(fontSize: 10),
                              ),
                            );
                          }
                          return const Text('');
                        },
                      ),
                    ),
                    leftTitles: AxisTitles(
                      sideTitles: SideTitles(
                        showTitles: true,
                        reservedSize: 50,
                        getTitlesWidget: (double value, TitleMeta meta) {
                          return Text(
                            value.toStringAsFixed(1),
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                            ),
                          );
                        },
                      ),
                    ),
                  ),
                  borderData: FlBorderData(
                    show: true,
                    border: Border.all(color: const Color(0xff37434d)),
                  ),
                  lineBarsData: linesList,
                  minY: globalMinY * 0.95,
                  maxY: globalMaxY * 1.05,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  // 평형별 비교 차트
  Widget _buildAreaComparisonChart(Map<String, dynamic> result) {
    final areaComparison = result['area_comparison'] as List? ?? [];

    if (areaComparison.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(32),
          child: Text(
            '평형별 비교 데이터가 없습니다',
            style: TextStyle(color: Colors.grey),
          ),
        ),
      );
    }

    // 평형별로 정렬
    final sortedAreas = List<Map<String, dynamic>>.from(areaComparison)
      ..sort((a, b) => (a['area'] as int).compareTo(b['area'] as int));

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                '평형별 평균 거래가',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 16),
              SizedBox(
                height: 220,
                child: BarChart(
                BarChartData(
                  alignment: BarChartAlignment.spaceAround,
                  maxY: sortedAreas
                      .map((area) => (area['avg_price'] as num).toDouble())
                      .reduce((a, b) => a > b ? a : b) * 1.2,
                  barTouchData: BarTouchData(
                    enabled: true,
                    touchTooltipData: BarTouchTooltipData(
                      getTooltipItem: (group, groupIndex, rod, rodIndex) {
                        final area = sortedAreas[group.x.toInt()];
                        return BarTooltipItem(
                          '${area['pyeong']}평\n${area['avg_price']}억원',
                          const TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.bold,
                          ),
                        );
                      },
                    ),
                  ),
                  titlesData: FlTitlesData(
                    show: true,
                    rightTitles: const AxisTitles(
                      sideTitles: SideTitles(showTitles: false),
                    ),
                    topTitles: const AxisTitles(
                      sideTitles: SideTitles(showTitles: false),
                    ),
                    bottomTitles: AxisTitles(
                      sideTitles: SideTitles(
                        showTitles: true,
                        getTitlesWidget: (double value, TitleMeta meta) {
                          final index = value.toInt();
                          if (index >= 0 && index < sortedAreas.length) {
                            final area = sortedAreas[index];
                            return SideTitleWidget(
                              axisSide: meta.axisSide,
                              child: Text(
                                '${area['pyeong']}평\n(${area['area']}㎡)',
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                ),
                                textAlign: TextAlign.center,
                              ),
                            );
                          }
                          return const Text('');
                        },
                        reservedSize: 40,
                      ),
                    ),
                    leftTitles: AxisTitles(
                      sideTitles: SideTitles(
                        showTitles: true,
                        reservedSize: 40,
                        getTitlesWidget: (double value, TitleMeta meta) {
                          return Text(
                            '${value.toStringAsFixed(1)}억',
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                            ),
                          );
                        },
                      ),
                    ),
                  ),
                  borderData: FlBorderData(
                    show: true,
                    border: Border.all(color: const Color(0xff37434d)),
                  ),
                  barGroups: sortedAreas.asMap().entries.map((entry) {
                    return BarChartGroupData(
                      x: entry.key,
                      barRods: [
                        BarChartRodData(
                          toY: (entry.value['avg_price'] as num).toDouble(),
                          gradient: LinearGradient(
                            colors: [
                              Theme.of(context).primaryColor,
                              Theme.of(context).primaryColor.withAlpha(179),
                            ],
                            begin: Alignment.bottomCenter,
                            end: Alignment.topCenter,
                          ),
                          width: 20,
                          borderRadius: const BorderRadius.only(
                            topLeft: Radius.circular(6),
                            topRight: Radius.circular(6),
                          ),
                        ),
                      ],
                    );
                  }).toList(),
                ),
              ),
            ),
            const SizedBox(height: 16),
            // 평형별 정보 리스트
            ...sortedAreas.map((area) {
              return ListTile(
                dense: true,
                leading: CircleAvatar(
                  backgroundColor: Theme.of(context).primaryColor.withAlpha(26),
                  child: Text(
                    '${area['pyeong']}',
                    style: TextStyle(
                      fontSize: 12,
                      color: Theme.of(context).primaryColor,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                title: Text(
                  '${area['avg_price']}억원',
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
                subtitle: Text('${area['area']}㎡ (${area['pyeong']}평)'),
                trailing: Text(
                  '${area['count']}건',
                  style: TextStyle(
                    color: Colors.grey[600],
                    fontSize: 12,
                  ),
                ),
              );
            }),
            ],
          ),
        ),
      ),
    );
  }

  // 예상 시세 카드
  Widget _buildPricePredictionCard(Map<String, dynamic> prediction) {
    final unit = widget.result['statistics']['unit'] ?? '억원';
    final predictedPrice = prediction['predicted_price'] ?? 0;
    final minPredicted = prediction['min_predicted'] ?? 0;
    final maxPredicted = prediction['max_predicted'] ?? 0;
    final trend = prediction['trend'] ?? '-';
    final confidence = prediction['confidence'] ?? '-';

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.trending_up, color: Theme.of(context).primaryColor),
                const SizedBox(width: 8),
                const Text(
                  '현재 예상 시세',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Center(
              child: Column(
                children: [
                  Text(
                    '$predictedPrice$unit',
                    style: TextStyle(
                      fontSize: 32,
                      fontWeight: FontWeight.bold,
                      color: Theme.of(context).primaryColor,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '예상 범위: $minPredicted ~ $maxPredicted$unit',
                    style: TextStyle(
                      fontSize: 14,
                      color: Colors.grey[600],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            const Divider(),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                Column(
                  children: [
                    Text(
                      '추세',
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.grey[600],
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      trend,
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                        color: trend == '상승' ? Colors.red : trend == '하락' ? Colors.blue : Colors.grey,
                      ),
                    ),
                  ],
                ),
                Column(
                  children: [
                    Text(
                      '신뢰도',
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.grey[600],
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      confidence,
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                        color: confidence == '높음' ? Colors.green : confidence == '보통' ? Colors.orange : Colors.grey,
                      ),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              '* 최근 ${prediction['recent_trade_count'] ?? 0}건의 거래를 기반으로 예측된 시세입니다.',
              style: TextStyle(
                fontSize: 11,
                color: Colors.grey[500],
              ),
            ),
          ],
        ),
      ),
    );
  }

  // 정책 뉴스 섹션
  Widget _buildPolicyNewsSection(Map<String, dynamic> policyNews) {
    final policy = policyNews['policy'] ?? '';
    final interestRate = policyNews['interest_rate'] ?? '';
    final regulations = policyNews['regulations'] ?? '';

    return Card(
      child: Column(
        children: [
          if (policy.isNotEmpty)
            ExpansionTile(
              leading: Icon(Icons.policy, color: Colors.blue[700]),
              title: const Text(
                '부동산 정책',
                style: TextStyle(fontWeight: FontWeight.bold),
              ),
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                    policy,
                    style: const TextStyle(fontSize: 14, height: 1.6),
                  ),
                ),
              ],
            ),
          if (interestRate.isNotEmpty)
            ExpansionTile(
              leading: Icon(Icons.percent, color: Colors.green[700]),
              title: const Text(
                '금리 동향',
                style: TextStyle(fontWeight: FontWeight.bold),
              ),
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                    interestRate,
                    style: const TextStyle(fontSize: 14, height: 1.6),
                  ),
                ),
              ],
            ),
          if (regulations.isNotEmpty)
            ExpansionTile(
              leading: Icon(Icons.gavel, color: Colors.orange[700]),
              title: const Text(
                '규제 현황',
                style: TextStyle(fontWeight: FontWeight.bold),
              ),
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                    regulations,
                    style: const TextStyle(fontSize: 14, height: 1.6),
                  ),
                ),
              ],
            ),
        ],
      ),
    );
  }

  // AI 개별 점수 섹션
  Widget _buildAIDetailsSection(List<dynamic> aiDetails, String combinedReport) {
    return Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Icon(Icons.smart_toy, color: Theme.of(context).primaryColor),
                const SizedBox(width: 8),
                const Text(
                  'AI 분석 리포트',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const Spacer(),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.purple.withAlpha(26),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    '듀얼 AI',
                    style: TextStyle(
                      fontSize: 12,
                      color: Colors.purple[700],
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ],
            ),
          ),
          // AI 개별 점수 표시
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              children: aiDetails.map((ai) {
                final provider = ai['provider'] ?? 'AI';
                final score = ai['score'] ?? 0;
                final isOpenAI = provider.toString().contains('OpenAI');

                return Expanded(
                  child: Container(
                    margin: const EdgeInsets.only(right: 8),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: isOpenAI
                          ? Colors.green.withAlpha(26)
                          : Colors.blue.withAlpha(26),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: isOpenAI
                            ? Colors.green.withAlpha(77)
                            : Colors.blue.withAlpha(77),
                      ),
                    ),
                    child: Column(
                      children: [
                        Icon(
                          isOpenAI ? Icons.auto_awesome : Icons.psychology,
                          color: isOpenAI ? Colors.green[700] : Colors.blue[700],
                          size: 20,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          isOpenAI ? 'OpenAI' : 'Gemini',
                          style: TextStyle(
                            fontSize: 11,
                            color: isOpenAI ? Colors.green[700] : Colors.blue[700],
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '$score점',
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.bold,
                            color: isOpenAI ? Colors.green[800] : Colors.blue[800],
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 16),
          // 통합 리포트
          Padding(
            padding: const EdgeInsets.all(16),
            child: Text(
              combinedReport,
              style: const TextStyle(
                fontSize: 14,
                height: 1.6,
              ),
            ),
          ),
        ],
      ),
    );
  }

  // 평당 시세 비교 카드
  Widget _buildPriceComparisonCard(Map<String, dynamic> comparison) {
    final targetPrice = comparison['target_price_per_pyeong'] ?? 0;
    final regionAvg = comparison['region_avg_per_pyeong'] ?? 0;
    final comparisonRate = comparison['comparison_rate'] ?? 0;
    final evaluation = comparison['evaluation'] ?? '적정';
    final percentile = comparison['percentile'] ?? 0;

    Color evaluationColor = Colors.orange;
    if (evaluation == '저평가') {
      evaluationColor = Colors.blue;
    } else if (evaluation == '고평가') {
      evaluationColor = Colors.red;
    }

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.compare_arrows, color: Theme.of(context).primaryColor),
                const SizedBox(width: 8),
                const Text(
                  '지역 내 상대 평가',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '현재 평당 시세',
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.grey[600],
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${targetPrice.toStringAsFixed(1)}만원/평',
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ],
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      '지역 평균',
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.grey[600],
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${regionAvg.toStringAsFixed(1)}만원/평',
                      style: TextStyle(
                        fontSize: 16,
                        color: Colors.grey[700],
                      ),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 16),
            const Divider(),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                Column(
                  children: [
                    Text(
                      '지역 평균 대비',
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.grey[600],
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${comparisonRate > 0 ? '+' : ''}${comparisonRate.toStringAsFixed(1)}%',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                        color: comparisonRate > 0 ? Colors.red : comparisonRate < 0 ? Colors.blue : Colors.grey,
                      ),
                    ),
                  ],
                ),
                Column(
                  children: [
                    Text(
                      '상대 평가',
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.grey[600],
                      ),
                    ),
                    const SizedBox(height: 4),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(
                        color: evaluationColor.withAlpha(26),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: evaluationColor),
                      ),
                      child: Text(
                        evaluation,
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                          color: evaluationColor,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 16),
            Text(
              '* 지역 내 상위 ${100 - percentile}%에 위치한 가격대입니다.',
              style: TextStyle(
                fontSize: 11,
                color: Colors.grey[500],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
