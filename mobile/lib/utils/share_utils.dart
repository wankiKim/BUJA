import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';

/// 분석 결과를 텍스트로 공유
Future<void> shareAnalysisResult({
  required String apartmentName,
  required String region,
  String? latestPrice,
  String? aiSummary,
}) async {
  final buffer = StringBuffer();
  buffer.writeln('[BUJA 부동산 AI 투자분석]');
  buffer.writeln('');
  buffer.writeln('$apartmentName ($region)');
  if (latestPrice != null && latestPrice.isNotEmpty) {
    buffer.writeln('최근 거래가: $latestPrice');
  }
  if (aiSummary != null && aiSummary.isNotEmpty) {
    buffer.writeln('');
    buffer.writeln('AI 분석 요약:');
    buffer.writeln(aiSummary);
  }
  buffer.writeln('');
  buffer.writeln('* BUJA 앱에서 더 자세한 분석을 확인하세요');

  await Share.share(buffer.toString());
}

/// 분석 결과를 공유할 수 있는 버튼 위젯
class ShareButton extends StatelessWidget {
  final String apartmentName;
  final String region;
  final String? latestPrice;
  final String? aiSummary;

  const ShareButton({
    super.key,
    required this.apartmentName,
    required this.region,
    this.latestPrice,
    this.aiSummary,
  });

  @override
  Widget build(BuildContext context) {
    return IconButton(
      icon: const Icon(Icons.share),
      tooltip: '공유',
      onPressed: () => shareAnalysisResult(
        apartmentName: apartmentName,
        region: region,
        latestPrice: latestPrice,
        aiSummary: aiSummary,
      ),
    );
  }
}
