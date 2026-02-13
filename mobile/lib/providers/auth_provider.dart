import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart' show debugPrint, kIsWeb;
import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../services/storage_service.dart';
import '../services/push_notification_service.dart';

class AuthProvider with ChangeNotifier {
  final ApiService _apiService = ApiService();
  final StorageService _storage = StorageService();
  PushNotificationService? _pushService;

  bool _isAuthenticated = false;
  bool _isLoading = false;
  Map<String, dynamic>? _user;
  String? _error;

  // 웹이 아닐 때만 PushNotificationService 초기화
  PushNotificationService? get pushService {
    if (!kIsWeb && _pushService == null) {
      _pushService = PushNotificationService();
    }
    return _pushService;
  }

  bool get isAuthenticated => _isAuthenticated;
  bool get isLoading => _isLoading;
  Map<String, dynamic>? get user => _user;
  String? get error => _error;

  // 초기화 (저장된 토큰 확인)
  Future<void> init() async {
    final accessToken = await _storage.getAccessToken();
    if (accessToken != null) {
      try {
        final response = await _apiService.getMe();
        _user = response['data'];
        _isAuthenticated = true;
        notifyListeners();

        // FCM 토큰 등록 (앱 재시작 시에도, 웹 제외)
        if (!kIsWeb) {
          pushService?.registerToken();
        }
      } catch (e) {
        // 토큰이 만료되었거나 유효하지 않음
        await _storage.clearAll();
      }
    }
  }

  // DioException에서 서버 에러 메시지 추출
  String _extractErrorMessage(dynamic e) {
    if (e is DioException && e.response?.data != null) {
      final data = e.response!.data;
      if (data is Map && data['message'] != null) {
        return data['message'].toString();
      }
    }
    if (e is DioException) {
      switch (e.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
          return '서버 연결 시간이 초과되었습니다. 네트워크를 확인해주세요.';
        case DioExceptionType.connectionError:
          return '서버에 연결할 수 없습니다. 네트워크를 확인해주세요.';
        default:
          return '서버 오류가 발생했습니다.';
      }
    }
    return '알 수 없는 오류가 발생했습니다.';
  }

  // 회원가입
  Future<bool> register({
    required String email,
    required String password,
    required String name,
    String? phone,
    required List<Map<String, dynamic>> consents,
  }) async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    try {
      final response = await _apiService.register(
        email: email,
        password: password,
        name: name,
        phone: phone,
        consents: consents,
      );

      final accessToken = response['data']['accessToken'];
      final refreshToken = response['data']['refreshToken'];

      await _storage.saveTokens(accessToken, refreshToken);

      _user = response['data']['user'];
      _isAuthenticated = true;
      _isLoading = false;
      notifyListeners();

      // FCM 토큰 등록 (웹 제외)
      if (!kIsWeb) {
        pushService?.registerToken();
      }

      return true;
    } catch (e) {
      _error = _extractErrorMessage(e);
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  // 로그인
  Future<bool> login({
    required String email,
    required String password,
  }) async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    try {
      final response = await _apiService.login(
        email: email,
        password: password,
      );

      debugPrint('[Auth] 로그인 응답 수신: ${response['success']}');

      final accessToken = response['data']['accessToken'];
      final refreshToken = response['data']['refreshToken'];

      await _storage.saveTokens(accessToken, refreshToken);
      debugPrint('[Auth] 토큰 저장 완료');

      _user = response['data']['user'];
      _isAuthenticated = true;
      _isLoading = false;
      notifyListeners();
      debugPrint('[Auth] 인증 상태 변경: $_isAuthenticated');

      // FCM 토큰 등록 (웹 제외)
      if (!kIsWeb) {
        try {
          pushService?.registerToken();
        } catch (pushError) {
          debugPrint('[Auth] 푸시 토큰 등록 에러 (무시): $pushError');
        }
      }

      debugPrint('[Auth] 로그인 성공 반환');
      return true;
    } catch (e) {
      debugPrint('[Auth] 로그인 에러: $e');
      _error = _extractErrorMessage(e);
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  // 로그아웃
  Future<void> logout() async {
    try {
      await _apiService.logout();
    } catch (e) {
      debugPrint('[Auth] 로그아웃 API 실패 (무시): $e');
    } finally {
      // API 성공/실패 관계없이 로컬 상태 정리
      _user = null;
      _isAuthenticated = false;
      notifyListeners();
    }
  }

  // 프로필 수정
  Future<bool> updateProfile({String? name, String? phone}) async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    try {
      final response = await _apiService.updateProfile(name: name, phone: phone);
      _user = response['data'];
      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = _extractErrorMessage(e);
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  // 비밀번호 변경
  Future<bool> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    try {
      await _apiService.changePassword(
        currentPassword: currentPassword,
        newPassword: newPassword,
      );
      _isLoading = false;
      notifyListeners();
      return true;
    } catch (e) {
      _error = _extractErrorMessage(e);
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  // 푸시 알림 설정 변경
  Future<bool> updatePushSettings(bool enabled) async {
    try {
      final response = await _apiService.updatePushSettings(enabled);
      _user = response['data'];
      notifyListeners();
      return true;
    } catch (e) {
      _error = _extractErrorMessage(e);
      notifyListeners();
      return false;
    }
  }

  // 에러 초기화
  void clearError() {
    _error = null;
    notifyListeners();
  }
}
