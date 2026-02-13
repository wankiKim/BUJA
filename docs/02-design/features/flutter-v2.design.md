# Flutter v2.0 UI 설계서

## 1. 개요

### 목적
백엔드 v2.0에서 추가된 신규 기능들의 Flutter UI를 설계합니다.

### 범위
- 시세 예측 UI
- 평당 비교 UI
- 정책 뉴스 UI
- AI 개별 점수 UI
- 아파트 선택 다이얼로그

### 연관 문서
- [analyze.design.md](analyze.design.md) - 백엔드 API 설계

---

## 2. 화면 구성

### 2.1 AnalysisResultScreen 업데이트

```
┌─────────────────────────────────────┐
│  🏠 광교푸르지오 (84㎡/25평)        │
│  수원시 영통구 이의동                │
├─────────────────────────────────────┤
│  ┌─────────────────────────────────┐│
│  │     🎯 투자 점수                ││
│  │        85점                     ││
│  │  OpenAI 87점 | Gemini 83점     ││  ← 🆕 AI 개별 점수
│  └─────────────────────────────────┘│
├─────────────────────────────────────┤
│  ┌─────────────────────────────────┐│
│  │  📈 예상 현재 시세              ││  ← 🆕 시세 예측
│  │     5.4억원 (5.2~5.6억)        ││
│  │     📊 상승 추세 | 신뢰도: 높음 ││
│  └─────────────────────────────────┘│
├─────────────────────────────────────┤
│  ┌─────────────────────────────────┐│
│  │  📊 평당 시세 비교              ││  ← 🆕 평당 비교
│  │  ━━━━━━━━━━●━━━━ 상위 35%      ││
│  │  1,580만원/평 (지역 평균 +3.9%) ││
│  └─────────────────────────────────┘│
├─────────────────────────────────────┤
│  ▼ 정책/금리 동향                   │  ← 🆕 정책 뉴스
│    • 수원특례시 재개발 30곳 선정... │
│    • 기준금리 동결, 시장 관망세...  │
├─────────────────────────────────────┤
│  ▼ AI 상세 분석                     │  ← 🆕 AI 상세
│    [OpenAI] [Gemini]                │
│    탭별 상세 분석 내용...           │
├─────────────────────────────────────┤
│  [가격 추이] [평형별 비교]          │
│  📈 차트 영역                       │
└─────────────────────────────────────┘
```

---

## 3. 컴포넌트 설계

### 3.1 시세 예측 카드 (PricePredictionCard)

#### 위치
`lib/widgets/analysis/price_prediction_card.dart`

#### Props
```dart
class PricePredictionCard extends StatelessWidget {
  final Map<String, dynamic> pricePrediction;
  final String unit; // '억원' or '만원/평'

  const PricePredictionCard({
    super.key,
    required this.pricePrediction,
    this.unit = '억원',
  });
}
```

#### UI 구조
```dart
Card(
  child: Padding(
    padding: EdgeInsets.all(16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // 헤더
        Row(
          children: [
            Icon(Icons.trending_up, color: Colors.blue),
            SizedBox(width: 8),
            Text('예상 현재 시세', style: TextStyle(fontWeight: FontWeight.bold)),
          ],
        ),
        SizedBox(height: 12),

        // 예측 가격
        Center(
          child: Text(
            '${pricePrediction['predicted_price']}$unit',
            style: TextStyle(fontSize: 32, fontWeight: FontWeight.bold),
          ),
        ),

        // 범위
        Center(
          child: Text(
            '(${pricePrediction['min_predicted']}~${pricePrediction['max_predicted']}$unit)',
            style: TextStyle(color: Colors.grey),
          ),
        ),

        SizedBox(height: 12),

        // 추세 및 신뢰도
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            _buildTrendChip(pricePrediction['trend']),
            SizedBox(width: 8),
            _buildConfidenceChip(pricePrediction['confidence']),
          ],
        ),
      ],
    ),
  ),
)
```

#### 추세 색상
```dart
Color _getTrendColor(String trend) {
  switch (trend) {
    case '상승': return Colors.red;
    case '하락': return Colors.blue;
    default: return Colors.grey;
  }
}

IconData _getTrendIcon(String trend) {
  switch (trend) {
    case '상승': return Icons.arrow_upward;
    case '하락': return Icons.arrow_downward;
    default: return Icons.remove;
  }
}
```

---

### 3.2 평당 비교 카드 (PriceComparisonCard)

#### 위치
`lib/widgets/analysis/price_comparison_card.dart`

#### Props
```dart
class PriceComparisonCard extends StatelessWidget {
  final Map<String, dynamic> priceComparison;

  const PriceComparisonCard({
    super.key,
    required this.priceComparison,
  });
}
```

#### UI 구조
```dart
Card(
  child: Padding(
    padding: EdgeInsets.all(16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // 헤더
        Row(
          children: [
            Icon(Icons.analytics, color: Colors.purple),
            SizedBox(width: 8),
            Text('평당 시세 비교', style: TextStyle(fontWeight: FontWeight.bold)),
          ],
        ),
        SizedBox(height: 16),

        // 백분위 슬라이더
        _buildPercentileSlider(priceComparison['percentile']),

        SizedBox(height: 8),

        // 상위 표시
        Center(
          child: Text(
            '상위 ${100 - priceComparison['percentile']}%',
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: _getEvaluationColor(priceComparison['evaluation']),
            ),
          ),
        ),

        SizedBox(height: 12),

        // 상세 정보
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            _buildInfoItem('평당가', '${priceComparison['target_price_per_pyeong']}만원'),
            _buildInfoItem('지역 평균 대비', '${priceComparison['comparison_rate'] > 0 ? '+' : ''}${priceComparison['comparison_rate']}%'),
            _buildEvaluationChip(priceComparison['evaluation']),
          ],
        ),
      ],
    ),
  ),
)
```

#### 백분위 슬라이더
```dart
Widget _buildPercentileSlider(int percentile) {
  return Column(
    children: [
      // 범위 표시
      Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text('저평가', style: TextStyle(fontSize: 12, color: Colors.grey)),
          Text('고평가', style: TextStyle(fontSize: 12, color: Colors.grey)),
        ],
      ),
      SizedBox(height: 4),

      // 슬라이더
      Stack(
        children: [
          // 배경 바
          Container(
            height: 8,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(4),
              gradient: LinearGradient(
                colors: [Colors.blue, Colors.green, Colors.orange, Colors.red],
              ),
            ),
          ),
          // 위치 표시
          Positioned(
            left: (percentile / 100) * (MediaQuery.of(context).size.width - 64) - 6,
            child: Container(
              width: 12,
              height: 12,
              decoration: BoxDecoration(
                color: Colors.white,
                shape: BoxShape.circle,
                border: Border.all(color: Colors.black, width: 2),
              ),
            ),
          ),
        ],
      ),
    ],
  );
}
```

#### 평가 색상
```dart
Color _getEvaluationColor(String evaluation) {
  switch (evaluation) {
    case '저평가': return Colors.blue;
    case '고평가': return Colors.red;
    default: return Colors.green;
  }
}
```

---

### 3.3 정책 뉴스 섹션 (PolicyNewsSection)

#### 위치
`lib/widgets/analysis/policy_news_section.dart`

#### Props
```dart
class PolicyNewsSection extends StatelessWidget {
  final Map<String, dynamic> policyNews;

  const PolicyNewsSection({
    super.key,
    required this.policyNews,
  });
}
```

#### UI 구조
```dart
Column(
  children: [
    // 정책 뉴스
    ExpansionTile(
      leading: Icon(Icons.policy, color: Colors.indigo),
      title: Text('부동산 정책'),
      children: [
        Padding(
          padding: EdgeInsets.all(16),
          child: Text(policyNews['policy'] ?? '정보 없음'),
        ),
      ],
    ),

    // 금리 동향
    ExpansionTile(
      leading: Icon(Icons.percent, color: Colors.orange),
      title: Text('금리 동향'),
      children: [
        Padding(
          padding: EdgeInsets.all(16),
          child: Text(policyNews['interest_rate'] ?? '정보 없음'),
        ),
      ],
    ),

    // 규제 정책
    ExpansionTile(
      leading: Icon(Icons.gavel, color: Colors.red),
      title: Text('규제 및 대출'),
      children: [
        Padding(
          padding: EdgeInsets.all(16),
          child: Text(policyNews['regulations'] ?? '정보 없음'),
        ),
      ],
    ),
  ],
)
```

---

### 3.4 AI 상세 분석 탭 (AIDetailsTab)

#### 위치
`lib/widgets/analysis/ai_details_tab.dart`

#### Props
```dart
class AIDetailsTab extends StatefulWidget {
  final String aiReport;
  final List<Map<String, dynamic>> aiDetails;

  const AIDetailsTab({
    super.key,
    required this.aiReport,
    required this.aiDetails,
  });
}
```

#### UI 구조
```dart
DefaultTabController(
  length: aiDetails.length + 1, // 종합 + 개별 AI
  child: Column(
    children: [
      // 탭 바
      TabBar(
        tabs: [
          Tab(text: '종합 (${_getAverageScore()}점)'),
          ...aiDetails.map((ai) => Tab(
            text: '${_getProviderShortName(ai['provider'])} (${ai['score']}점)',
          )),
        ],
      ),

      // 탭 내용
      Expanded(
        child: TabBarView(
          children: [
            // 종합 분석
            SingleChildScrollView(
              padding: EdgeInsets.all(16),
              child: MarkdownBody(data: aiReport),
            ),

            // 개별 AI 분석
            ...aiDetails.map((ai) => SingleChildScrollView(
              padding: EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildScoreCard(ai['provider'], ai['score']),
                  SizedBox(height: 16),
                  Text('이 AI의 분석은 종합 리포트에 포함되어 있습니다.'),
                ],
              ),
            )),
          ],
        ),
      ),
    ],
  ),
)
```

#### 점수 카드
```dart
Widget _buildScoreCard(String provider, int score) {
  return Card(
    color: _getScoreColor(score).withOpacity(0.1),
    child: Padding(
      padding: EdgeInsets.all(16),
      child: Row(
        children: [
          // 로고
          _getProviderIcon(provider),
          SizedBox(width: 16),

          // 정보
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(provider, style: TextStyle(fontWeight: FontWeight.bold)),
              Text('투자 점수: $score점', style: TextStyle(fontSize: 24)),
            ],
          ),
        ],
      ),
    ),
  );
}

Widget _getProviderIcon(String provider) {
  if (provider.contains('OpenAI')) {
    return Image.asset('assets/icons/openai.png', width: 40, height: 40);
  } else if (provider.contains('Gemini')) {
    return Image.asset('assets/icons/gemini.png', width: 40, height: 40);
  }
  return Icon(Icons.smart_toy, size: 40);
}
```

---

### 3.5 아파트 선택 다이얼로그 (ApartmentSelectionDialog)

#### 위치
`lib/widgets/dialogs/apartment_selection_dialog.dart`

#### Props
```dart
class ApartmentSelectionDialog extends StatelessWidget {
  final String query;
  final List<Map<String, dynamic>> apartments;
  final Function(String) onSelected;

  const ApartmentSelectionDialog({
    super.key,
    required this.query,
    required this.apartments,
    required this.onSelected,
  });
}
```

#### UI 구조
```dart
AlertDialog(
  title: Text('아파트 선택'),
  content: SizedBox(
    width: double.maxFinite,
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          "'$query'에서 ${apartments.length}개 아파트를 찾았습니다.",
          style: TextStyle(color: Colors.grey),
        ),
        SizedBox(height: 16),

        // 아파트 목록
        Flexible(
          child: ListView.builder(
            shrinkWrap: true,
            itemCount: apartments.length,
            itemBuilder: (context, index) {
              final apt = apartments[index];
              return _buildApartmentTile(apt);
            },
          ),
        ),
      ],
    ),
  ),
  actions: [
    TextButton(
      onPressed: () => Navigator.pop(context),
      child: Text('취소'),
    ),
  ],
)
```

#### 아파트 타일
```dart
Widget _buildApartmentTile(Map<String, dynamic> apt) {
  return ListTile(
    onTap: () {
      Navigator.pop(context);
      onSelected(apt['name']);
    },
    leading: CircleAvatar(
      backgroundColor: Colors.blue.withOpacity(0.1),
      child: Text('${apt['pyeong']}평'),
    ),
    title: Text(apt['name']),
    subtitle: Text('${apt['dong']} | ${apt['count']}건 거래'),
    trailing: Column(
      mainAxisAlignment: MainAxisAlignment.center,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Text(
          '${apt['recent_price']}억',
          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
        ),
        Text(
          '${apt['recent_area']}㎡',
          style: TextStyle(color: Colors.grey, fontSize: 12),
        ),
      ],
    ),
  );
}
```

#### 호출 방법
```dart
// API 응답 처리
if (response['selection_required'] == true) {
  final selected = await showDialog<String>(
    context: context,
    builder: (context) => ApartmentSelectionDialog(
      query: response['query'],
      apartments: List<Map<String, dynamic>>.from(response['available_apartments']),
      onSelected: (name) => Navigator.pop(context, name),
    ),
  );

  if (selected != null) {
    // 선택한 아파트로 재검색
    await analyzeApartment('$query $selected');
  }
}
```

---

## 4. API 응답 처리

### 4.1 AnalysisResult 모델 업데이트

```dart
// lib/models/analysis_result.dart

class AnalysisResult {
  final String apartmentName;
  final String region;
  final String analysisType;
  final int? mainArea;
  final Map<String, dynamic> statistics;
  final int investmentScore;
  final String aiReport;

  // 🆕 v2.0 필드
  final Map<String, dynamic>? pricePrediction;
  final Map<String, dynamic>? priceComparison;
  final Map<String, dynamic>? policyNews;
  final List<Map<String, dynamic>>? aiDetails;

  AnalysisResult({
    required this.apartmentName,
    required this.region,
    required this.analysisType,
    this.mainArea,
    required this.statistics,
    required this.investmentScore,
    required this.aiReport,
    this.pricePrediction,
    this.priceComparison,
    this.policyNews,
    this.aiDetails,
  });

  factory AnalysisResult.fromJson(Map<String, dynamic> json) {
    return AnalysisResult(
      apartmentName: json['apartment_name'] ?? '',
      region: json['region'] ?? '',
      analysisType: json['analysisType'] ?? 'apartment',
      mainArea: json['main_area'],
      statistics: json['statistics'] ?? {},
      investmentScore: json['investment_score'] ?? 0,
      aiReport: json['ai_report'] ?? '',
      pricePrediction: json['price_prediction'],
      priceComparison: json['price_comparison'],
      policyNews: json['policy_news'],
      aiDetails: json['ai_details'] != null
          ? List<Map<String, dynamic>>.from(json['ai_details'])
          : null,
    );
  }
}
```

### 4.2 API 서비스 업데이트

```dart
// lib/services/api_service.dart

Future<Map<String, dynamic>> analyzeApartment(String query, {int? selectedArea}) async {
  final response = await _dio.post('/analyze', data: {
    'query': query,
    if (selectedArea != null) 'selected_area': selectedArea,
  });

  final data = response.data;

  // 선택 필요 체크
  if (data['selection_required'] == true) {
    return {
      'selection_required': true,
      'query': data['query'],
      'available_apartments': data['available_apartments'],
    };
  }

  return data;
}
```

---

## 5. 구현 체크리스트

### 위젯
- [ ] PricePredictionCard
- [ ] PriceComparisonCard
- [ ] PolicyNewsSection
- [ ] AIDetailsTab
- [ ] ApartmentSelectionDialog

### 모델
- [ ] AnalysisResult 업데이트

### 화면
- [ ] AnalysisResultScreen v2.0 통합

### 에셋
- [ ] assets/icons/openai.png
- [ ] assets/icons/gemini.png

---

## 6. 버전 정보

| 버전 | 날짜 | 변경사항 |
|------|------|----------|
| 1.0 | 2026-02-07 | 최초 작성 |
