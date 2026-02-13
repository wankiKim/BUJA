import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'storage_service.dart';

class ApiService {
  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;

  late Dio _dio;
  final StorageService _storage = StorageService();

  ApiService._internal() {
    final baseUrl = dotenv.env['API_BASE_URL'] ?? 'http://localhost:3000/api';

    _dio = Dio(
      BaseOptions(
        baseUrl: baseUrl,
        connectTimeout: const Duration(seconds: 30),
        receiveTimeout: const Duration(seconds: 90),
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true', // ngrok 경고 페이지 건너뛰기
        },
      ),
    );

    // Interceptor 추가
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          // Access Token 추가
          final accessToken = await _storage.getAccessToken();
          if (accessToken != null) {
            options.headers['Authorization'] = 'Bearer $accessToken';
          }
          return handler.next(options);
        },
        onError: (error, handler) async {
          // 401 에러 시 토큰 갱신 시도
          // 단, 리프레시 요청 자체가 실패한 경우 무한루프 방지
          if (error.response?.statusCode == 401 &&
              !error.requestOptions.path.contains('/auth/refresh')) {
            final refreshToken = await _storage.getRefreshToken();

            if (refreshToken != null) {
              try {
                // 리프레시용 별도 Dio 인스턴스 사용 (인터셉터 순환 방지)
                final refreshDio = Dio(BaseOptions(
                  baseUrl: _dio.options.baseUrl,
                  headers: {'Content-Type': 'application/json'},
                ));
                final response = await refreshDio.post('/auth/refresh', data: {
                  'refreshToken': refreshToken,
                });

                final newAccessToken = response.data['data']['accessToken'];
                final newRefreshToken = response.data['data']['refreshToken'];

                await _storage.saveTokens(newAccessToken, newRefreshToken);

                // 원래 요청 재시도
                error.requestOptions.headers['Authorization'] =
                    'Bearer $newAccessToken';
                return handler.resolve(await _dio.fetch(error.requestOptions));
              } catch (e) {
                // 토큰 갱신 실패 시 로그아웃
                await _storage.clearAll();
                return handler.reject(error);
              }
            }
          }

          return handler.next(error);
        },
      ),
    );
  }

  // 회원가입
  Future<Map<String, dynamic>> register({
    required String email,
    required String password,
    required String name,
    String? phone,
    required List<Map<String, dynamic>> consents,
  }) async {
    try {
      final response = await _dio.post('/auth/register', data: {
        'email': email,
        'password': password,
        'name': name,
        'phone': phone,
        'consents': consents,
      });
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // 로그인
  Future<Map<String, dynamic>> login({
    required String email,
    required String password,
  }) async {
    try {
      debugPrint('[API] 로그인 요청: $email → ${_dio.options.baseUrl}/auth/login');
      final response = await _dio.post('/auth/login', data: {
        'email': email,
        'password': password,
      });
      debugPrint('[API] 로그인 응답: ${response.statusCode}');
      return response.data;
    } catch (e) {
      debugPrint('[API] 로그인 에러: $e');
      rethrow;
    }
  }

  // 로그아웃
  Future<void> logout() async {
    try {
      await _dio.post('/auth/logout');
    } catch (e) {
      // 로그아웃은 실패해도 로컬 데이터는 삭제
    } finally {
      await _storage.clearAll();
    }
  }

  // 내 정보 조회
  Future<Map<String, dynamic>> getMe() async {
    try {
      final response = await _dio.get('/auth/me');
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // 동의서 목록 조회
  // 활성화된 동의서 조회 (회원가입용 - 인증 불필요)
  Future<List<dynamic>> getActiveConsents() async {
    final response = await _dio.get('/consents/active');
    if (response.data is Map) {
      final data = response.data as Map<String, dynamic>;
      return List<dynamic>.from(data['data'] as List);
    } else {
      throw Exception('예상치 못한 응답 형식');
    }
  }

  // 모든 동의서 조회 (어드민 전용)
  Future<List<dynamic>> getConsents() async {
    try {
      final response = await _dio.get('/consents');
      return response.data['data'];
    } catch (e) {
      rethrow;
    }
  }

  // 아파트 분석
  Future<Map<String, dynamic>> analyzeApartment({
    required String query,
    int? selectedArea,
  }) async {
    try {
      final response = await _dio.post(
        '/analyze',
        data: {
          'query': query,
          if (selectedArea != null) 'selected_area': selectedArea,
        },
        options: Options(
          receiveTimeout: const Duration(minutes: 3),
        ),
      );
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // 관심단지 목록
  Future<List<dynamic>> getWatchlist() async {
    try {
      final response = await _dio.get('/watchlist');
      return response.data['data'];
    } catch (e) {
      rethrow;
    }
  }

  // 관심단지 추가
  Future<Map<String, dynamic>> addWatchlist({
    required String apartmentName,
    required String region,
    String? dong,
    int? area,
    int? pyeong,
    int? buildYear,
    double? latestPrice,
    String? latestDealDate,
    int? thresholdPrice,
    String? memo,
  }) async {
    try {
      final response = await _dio.post('/watchlist', data: {
        'apartmentName': apartmentName,
        'region': region,
        if (dong != null) 'dong': dong,
        if (area != null) 'area': area,
        if (pyeong != null) 'pyeong': pyeong,
        if (buildYear != null) 'buildYear': buildYear,
        if (latestPrice != null) 'latestPrice': latestPrice,
        if (latestDealDate != null) 'latestDealDate': latestDealDate,
        if (thresholdPrice != null) 'thresholdPrice': thresholdPrice,
        if (memo != null) 'memo': memo,
      });
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // 관심단지 수정
  Future<Map<String, dynamic>> updateWatchlist({
    required String id,
    bool? alertEnabled,
    int? thresholdPrice,
    String? memo,
  }) async {
    try {
      final response = await _dio.put('/watchlist/$id', data: {
        if (alertEnabled != null) 'alertEnabled': alertEnabled,
        if (thresholdPrice != null) 'thresholdPrice': thresholdPrice,
        if (memo != null) 'memo': memo,
      });
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // 관심단지 삭제
  Future<void> deleteWatchlist(String id) async {
    try {
      await _dio.delete('/watchlist/$id');
    } catch (e) {
      rethrow;
    }
  }

  // FCM 토큰 등록
  Future<void> updatePushToken(String token) async {
    try {
      await _dio.put('/auth/push-token', data: {
        'pushToken': token,
      });
    } catch (e) {
      rethrow;
    }
  }

  // ── 구독 API ──

  // 구독 상태 조회
  Future<Map<String, dynamic>> getSubscriptionStatus() async {
    try {
      final response = await _dio.get('/subscription/status');
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // 인앱 결제 영수증 검증
  Future<Map<String, dynamic>> verifySubscription({
    required String platform,
    required String receiptData,
    required String productId,
  }) async {
    try {
      final response = await _dio.post('/subscription/verify', data: {
        'platform': platform,
        'receiptData': receiptData,
        'productId': productId,
      });
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // 구독 복원
  Future<Map<String, dynamic>> restoreSubscription({
    required String platform,
    required String receiptData,
  }) async {
    try {
      final response = await _dio.post('/subscription/restore', data: {
        'platform': platform,
        'receiptData': receiptData,
      });
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // ── 검색 API ──

  // 인기검색어 조회
  Future<List<dynamic>> getPopularSearches({int limit = 10, int days = 7}) async {
    try {
      final response = await _dio.get('/search/popular', queryParameters: {
        'limit': limit,
        'days': days,
      });
      return response.data['data'];
    } catch (e) {
      rethrow;
    }
  }

  // 내 최근 검색 조회
  Future<List<dynamic>> getRecentSearches({int limit = 20}) async {
    try {
      final response = await _dio.get('/search/recent', queryParameters: {
        'limit': limit,
      });
      return response.data['data'];
    } catch (e) {
      rethrow;
    }
  }

  // 내 검색 기록 전체 삭제
  Future<void> clearRecentSearches() async {
    try {
      await _dio.delete('/search/recent');
    } catch (e) {
      rethrow;
    }
  }

  // 비밀번호 재설정 요청
  Future<Map<String, dynamic>> requestPasswordReset(String email) async {
    try {
      final response = await _dio.post('/auth/forgot-password', data: {'email': email});
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // 비밀번호 재설정
  Future<Map<String, dynamic>> resetPassword({
    required String email,
    required String code,
    required String newPassword,
  }) async {
    try {
      final response = await _dio.post('/auth/reset-password', data: {
        'email': email,
        'code': code,
        'newPassword': newPassword,
      });
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // ── 프로필 API ──

  // 프로필 수정
  Future<Map<String, dynamic>> updateProfile({
    String? name,
    String? phone,
  }) async {
    try {
      final response = await _dio.put('/auth/me', data: {
        if (name != null) 'name': name,
        if (phone != null) 'phone': phone,
      });
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // 비밀번호 변경
  Future<Map<String, dynamic>> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    try {
      final response = await _dio.put('/auth/me/password', data: {
        'currentPassword': currentPassword,
        'newPassword': newPassword,
      });
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // 푸시 알림 설정 변경
  Future<Map<String, dynamic>> updatePushSettings(bool enabled) async {
    try {
      final response = await _dio.put('/auth/me', data: {
        'pushEnabled': enabled,
      });
      return response.data;
    } catch (e) {
      rethrow;
    }
  }

  // ── 관심단지 확장 ──

  // 관심단지 등록 여부 체크
  Future<Map<String, dynamic>> checkWatchlist({
    required String apartmentName,
    required String region,
    int? area,
  }) async {
    try {
      final response = await _dio.get('/watchlist/check', queryParameters: {
        'apartmentName': apartmentName,
        'region': region,
        if (area != null) 'area': area,
      });
      return response.data['data'];
    } catch (e) {
      rethrow;
    }
  }
}
