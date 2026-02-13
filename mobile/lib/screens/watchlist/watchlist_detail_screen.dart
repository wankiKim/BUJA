import 'package:flutter/material.dart';
import '../../services/api_service.dart';

class WatchlistDetailScreen extends StatefulWidget {
  final Map<String, dynamic> watchlist;

  const WatchlistDetailScreen({
    Key? key,
    required this.watchlist,
  }) : super(key: key);

  @override
  State<WatchlistDetailScreen> createState() => _WatchlistDetailScreenState();
}

class _WatchlistDetailScreenState extends State<WatchlistDetailScreen> {
  final ApiService _api = ApiService();
  final _formKey = GlobalKey<FormState>();

  late bool _alertEnabled;
  late TextEditingController _thresholdPriceController;
  late TextEditingController _memoController;
  bool _isLoading = false;

  @override
  void initState() {
    super.initState();
    _alertEnabled = widget.watchlist['alertEnabled'] ?? true;
    _thresholdPriceController = TextEditingController(
      text: widget.watchlist['thresholdPrice']?.toString() ?? '',
    );
    _memoController = TextEditingController(
      text: widget.watchlist['memo'] ?? '',
    );
  }

  @override
  void dispose() {
    _thresholdPriceController.dispose();
    _memoController.dispose();
    super.dispose();
  }

  Future<void> _saveChanges() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isLoading = true);

    try {
      final thresholdPrice = _thresholdPriceController.text.isEmpty
          ? 0
          : int.parse(_thresholdPriceController.text);

      await _api.updateWatchlist(
        id: widget.watchlist['_id'],
        alertEnabled: _alertEnabled,
        thresholdPrice: thresholdPrice,
        memo: _memoController.text.trim(),
      );

      if (!mounted) return;

      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('관심단지 설정이 저장되었습니다'),
          backgroundColor: Colors.green,
        ),
      );

      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('저장 실패: $e'),
          backgroundColor: Colors.red,
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final dong = widget.watchlist['dong'] ?? '';
    final latestPrice = widget.watchlist['latestPrice'];
    final latestDealDate = widget.watchlist['latestDealDate'];
    final buildYear = widget.watchlist['buildYear'];
    final pyeong = widget.watchlist['pyeong'];

    return Scaffold(
      appBar: AppBar(
        title: const Text('관심단지 설정'),
        actions: [
          if (_isLoading)
            const Center(
              child: Padding(
                padding: EdgeInsets.all(16.0),
                child: SizedBox(
                  width: 20,
                  height: 20,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
              ),
            )
          else
            IconButton(
              icon: const Icon(Icons.save),
              onPressed: _saveChanges,
              tooltip: '저장',
            ),
        ],
      ),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // 아파트 정보 카드
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      widget.watchlist['apartmentName'] ?? '',
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                            fontWeight: FontWeight.bold,
                          ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        const Icon(Icons.location_on, size: 16, color: Colors.grey),
                        const SizedBox(width: 4),
                        Expanded(
                          child: Text(
                            dong.isNotEmpty
                                ? '${widget.watchlist['region'] ?? ''} $dong'
                                : widget.watchlist['region'] ?? '',
                            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                                  color: Colors.grey[700],
                                ),
                          ),
                        ),
                      ],
                    ),
                    // 확장 정보 그리드
                    if (latestPrice != null || buildYear != null || pyeong != null) ...[
                      const SizedBox(height: 16),
                      const Divider(height: 1),
                      const SizedBox(height: 16),
                      Row(
                        children: [
                          if (latestPrice != null)
                            Expanded(
                              child: _buildInfoItem(
                                '최근 거래가',
                                _formatPrice(latestPrice),
                                Icons.attach_money,
                              ),
                            ),
                          if (pyeong != null)
                            Expanded(
                              child: _buildInfoItem(
                                '평수',
                                '$pyeong평',
                                Icons.straighten,
                              ),
                            ),
                          if (buildYear != null)
                            Expanded(
                              child: _buildInfoItem(
                                '준공년도',
                                '${buildYear}년',
                                Icons.calendar_today,
                              ),
                            ),
                        ],
                      ),
                      if (latestDealDate != null) ...[
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            const Icon(Icons.access_time, size: 14, color: Colors.grey),
                            const SizedBox(width: 4),
                            Text(
                              '최근 거래일: $latestDealDate',
                              style: TextStyle(fontSize: 12, color: Colors.grey[600]),
                            ),
                          ],
                        ),
                      ],
                    ],
                    if (widget.watchlist['area'] != null) ...[
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          const Icon(Icons.straighten, size: 16, color: Colors.grey),
                          const SizedBox(width: 4),
                          Text(
                            '${widget.watchlist['area']}m2',
                            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                                  color: Colors.grey[700],
                                ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ),

            const SizedBox(height: 24),

            // 메모 섹션
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.note_alt, color: Colors.amber[700]),
                        const SizedBox(width: 8),
                        Text(
                          '메모',
                          style: Theme.of(context).textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.bold,
                              ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _memoController,
                      maxLines: 4,
                      maxLength: 500,
                      decoration: const InputDecoration(
                        hintText: '이 단지에 대한 메모를 남겨보세요...',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ],
                ),
              ),
            ),

            const SizedBox(height: 16),

            // 알림 설정 섹션
            Card(
              child: Column(
                children: [
                  SwitchListTile(
                    title: const Text('가격 변동 알림'),
                    subtitle: Text(
                      _alertEnabled
                          ? '가격 변동 시 푸시 알림을 받습니다'
                          : '알림이 비활성화되어 있습니다',
                    ),
                    value: _alertEnabled,
                    onChanged: (value) {
                      setState(() => _alertEnabled = value);
                    },
                    secondary: Icon(
                      _alertEnabled ? Icons.notifications_active : Icons.notifications_off,
                      color: _alertEnabled ? Colors.blue : Colors.grey,
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 16),

            // 기준 가격 설정
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.price_change, color: Colors.blue),
                        const SizedBox(width: 8),
                        Text(
                          '알림 기준 가격',
                          style: Theme.of(context).textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.bold,
                              ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      '설정한 가격 이하로 매물이 나올 때 알림을 받습니다',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: Colors.grey[600],
                          ),
                    ),
                    const SizedBox(height: 16),
                    TextFormField(
                      controller: _thresholdPriceController,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: '기준 가격 (만원)',
                        hintText: '예: 30000',
                        suffixText: '만원',
                        prefixIcon: const Icon(Icons.attach_money),
                        border: const OutlineInputBorder(),
                        helperText: '미설정 시 모든 거래에 대해 알림',
                      ),
                      validator: (value) {
                        if (value == null || value.isEmpty) return null;

                        final price = int.tryParse(value);
                        if (price == null) {
                          return '숫자만 입력 가능합니다';
                        }
                        if (price < 0) {
                          return '0 이상의 값을 입력하세요';
                        }
                        return null;
                      },
                    ),
                  ],
                ),
              ),
            ),

            const SizedBox(height: 24),

            // 저장 버튼
            ElevatedButton.icon(
              onPressed: _isLoading ? null : _saveChanges,
              icon: _isLoading
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.save),
              label: Text(_isLoading ? '저장 중...' : '저장'),
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 16),
                backgroundColor: Colors.blue,
                foregroundColor: Colors.white,
              ),
            ),

            const SizedBox(height: 8),

            // 등록일
            Center(
              child: Text(
                '등록일: ${_formatDate(widget.watchlist['createdAt'])}',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: Colors.grey[600],
                    ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInfoItem(String label, String value, IconData icon) {
    return Column(
      children: [
        Icon(icon, size: 20, color: Theme.of(context).primaryColor),
        const SizedBox(height: 4),
        Text(
          value,
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.bold,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          label,
          style: TextStyle(
            fontSize: 11,
            color: Colors.grey[600],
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

  String _formatDate(dynamic dateStr) {
    if (dateStr == null) return '';
    try {
      final date = DateTime.parse(dateStr.toString());
      return '${date.year}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';
    } catch (e) {
      return '';
    }
  }
}
