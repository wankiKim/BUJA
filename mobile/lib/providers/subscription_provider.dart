import 'package:flutter/material.dart';
import '../services/api_service.dart';

class SubscriptionProvider with ChangeNotifier {
  final ApiService _apiService = ApiService();

  String _tier = 'free';
  int _dailyLimit = 10;
  int _usedToday = 0;
  int _remainingToday = 10;
  String? _expiresAt;
  bool _autoRenew = false;
  String? _platform;
  bool _isLoading = false;

  String get tier => _tier;
  int get dailyLimit => _dailyLimit;
  int get usedToday => _usedToday;
  int get remainingToday => _remainingToday;
  String? get expiresAt => _expiresAt;
  bool get autoRenew => _autoRenew;
  String? get platform => _platform;
  bool get isLoading => _isLoading;

  String get tierDisplayName {
    switch (_tier) {
      case 'gold':
        return 'Gold';
      case 'vip':
        return 'VIP';
      default:
        return 'Free';
    }
  }

  Color get tierColor {
    switch (_tier) {
      case 'gold':
        return const Color(0xFFFFB300);
      case 'vip':
        return const Color(0xFF7C4DFF);
      default:
        return Colors.grey;
    }
  }

  bool get isUnlimited => _dailyLimit == -1;

  Future<void> loadStatus() async {
    _isLoading = true;
    notifyListeners();

    try {
      final response = await _apiService.getSubscriptionStatus();
      final data = response['data'];

      _tier = data['tier'] ?? 'free';
      _dailyLimit = data['dailyLimit'] ?? 10;
      _usedToday = data['usedToday'] ?? 0;
      _remainingToday = data['remainingToday'] ?? 10;
      _expiresAt = data['expiresAt'];
      _autoRenew = data['autoRenew'] ?? false;
      _platform = data['platform'];
    } catch (e) {
      // 로드 실패 시 기본값 유지
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  void incrementUsage() {
    _usedToday++;
    if (!isUnlimited) {
      _remainingToday = (_dailyLimit - _usedToday).clamp(0, _dailyLimit);
    }
    notifyListeners();
  }

  void reset() {
    _tier = 'free';
    _dailyLimit = 10;
    _usedToday = 0;
    _remainingToday = 10;
    _expiresAt = null;
    _autoRenew = false;
    _platform = null;
    notifyListeners();
  }
}
