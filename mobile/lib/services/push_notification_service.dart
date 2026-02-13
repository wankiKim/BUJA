import 'dart:convert';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'api_service.dart';
import '../screens/notification/notification_center_screen.dart';

class PushNotificationService {
  static final PushNotificationService _instance = PushNotificationService._internal();
  factory PushNotificationService() => _instance;

  // Firebase가 초기화되지 않았을 수 있으므로 lazy 접근
  FirebaseMessaging? _firebaseMessaging;
  final FlutterLocalNotificationsPlugin _localNotifications = FlutterLocalNotificationsPlugin();
  final ApiService _apiService = ApiService();

  // 딥링킹을 위한 글로벌 네비게이터 키
  static final GlobalKey<NavigatorState> navigatorKey = GlobalKey<NavigatorState>();

  bool _isFirebaseAvailable = false;

  PushNotificationService._internal();

  /// Firebase가 사용 가능한지 체크하고 인스턴스 반환
  FirebaseMessaging? get _messaging {
    if (!_isFirebaseAvailable) {
      try {
        Firebase.app(); // 초기화 여부 확인
        _firebaseMessaging = FirebaseMessaging.instance;
        _isFirebaseAvailable = true;
      } catch (_) {
        return null;
      }
    }
    return _firebaseMessaging;
  }

  Future<void> initialize() async {
    final messaging = _messaging;
    if (messaging == null) {
      debugPrint('[Push] Firebase 미초기화 - 푸시 서비스 스킵');
      return;
    }

    // 권한 요청
    NotificationSettings settings = await messaging.requestPermission(
      alert: true,
      badge: true,
      sound: true,
    );

    if (settings.authorizationStatus == AuthorizationStatus.authorized) {
      debugPrint('[Push] 푸시 알림 권한 허용됨');

      // 토큰 갱신 리스너 등록
      messaging.onTokenRefresh.listen((newToken) {
        debugPrint('[Push] FCM Token 갱신: $newToken');
        _apiService.updatePushToken(newToken).catchError((e) {
          debugPrint('[Push] 푸시 토큰 갱신 실패: $e');
        });
      });
    }

    // 로컬 알림 초기화
    const AndroidInitializationSettings androidSettings =
        AndroidInitializationSettings('@mipmap/ic_launcher');

    const DarwinInitializationSettings iosSettings = DarwinInitializationSettings(
      requestAlertPermission: true,
      requestBadgePermission: true,
      requestSoundPermission: true,
    );

    const InitializationSettings initSettings = InitializationSettings(
      android: androidSettings,
      iOS: iosSettings,
    );

    await _localNotifications.initialize(
      initSettings,
      onDidReceiveNotificationResponse: _onNotificationTapped,
    );

    // 포그라운드 메시지 핸들러
    FirebaseMessaging.onMessage.listen(_handleForegroundMessage);

    // 백그라운드 메시지 핸들러
    FirebaseMessaging.onMessageOpenedApp.listen(_handleBackgroundMessage);

    // 앱이 종료된 상태에서 푸시 알림으로 앱을 열었을 때
    RemoteMessage? initialMessage = await messaging.getInitialMessage();
    if (initialMessage != null) {
      _handleBackgroundMessage(initialMessage);
    }
  }

  // 로그인 후 FCM 토큰 등록
  Future<void> registerToken() async {
    try {
      final messaging = _messaging;
      if (messaging == null) {
        debugPrint('[Push] Firebase 미초기화 - 토큰 등록 스킵');
        return;
      }
      String? token = await messaging.getToken();
      if (token != null) {
        debugPrint('[Push] FCM Token 등록: $token');
        await _apiService.updatePushToken(token);
        debugPrint('[Push] FCM Token 등록 성공');
      }
    } catch (e) {
      debugPrint('[Push] 푸시 토큰 등록 실패: $e');
    }
  }

  void _handleForegroundMessage(RemoteMessage message) {
    debugPrint('[Push] 포그라운드 메시지 수신: ${message.notification?.title}');

    // 알림 센터에 저장
    NotificationCenterScreen.saveNotification(
      title: message.notification?.title ?? '',
      body: message.notification?.body ?? '',
      data: message.data,
    );

    // 로컬 알림 표시
    _showLocalNotification(
      message.notification?.title ?? '',
      message.notification?.body ?? '',
      message.data,
    );
  }

  void _handleBackgroundMessage(RemoteMessage message) {
    debugPrint('[Push] 백그라운드 메시지 처리: ${message.notification?.title}');
    _navigateFromMessage(message.data);
  }

  Future<void> _showLocalNotification(
    String title,
    String body,
    Map<String, dynamic> data,
  ) async {
    const AndroidNotificationDetails androidDetails = AndroidNotificationDetails(
      'buja_channel',
      'BUJA 알림',
      channelDescription: '부동산 AI 투자분석 알림',
      importance: Importance.high,
      priority: Priority.high,
    );

    const DarwinNotificationDetails iosDetails = DarwinNotificationDetails(
      presentAlert: true,
      presentBadge: true,
      presentSound: true,
    );

    const NotificationDetails notificationDetails = NotificationDetails(
      android: androidDetails,
      iOS: iosDetails,
    );

    await _localNotifications.show(
      DateTime.now().millisecondsSinceEpoch ~/ 1000,
      title,
      body,
      notificationDetails,
      payload: jsonEncode(data),
    );
  }

  void _onNotificationTapped(NotificationResponse response) {
    debugPrint('[Push] 알림 탭: ${response.payload}');
    if (response.payload != null && response.payload!.isNotEmpty) {
      try {
        final data = jsonDecode(response.payload!);
        _navigateFromMessage(Map<String, dynamic>.from(data));
      } catch (_) {
        // payload가 JSON이 아닌 경우 무시
      }
    }
  }

  /// 알림 데이터 기반 딥링킹
  void _navigateFromMessage(Map<String, dynamic> data) {
    final navigator = navigatorKey.currentState;
    if (navigator == null) return;

    final type = data['type'] as String?;
    switch (type) {
      case 'watchlist':
        navigator.pushNamed('/home', arguments: {'tab': 1}); // 관심단지 탭
        break;
      case 'analysis':
        navigator.pushNamed('/home', arguments: {'tab': 2}); // 분석이력 탭
        break;
      case 'subscription':
        navigator.pushNamed('/subscription');
        break;
      default:
        navigator.pushNamed('/home');
    }
  }
}

// 백그라운드 메시지 핸들러 (top-level 함수로 정의)
@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  debugPrint('[Push] 백그라운드 메시지 수신: ${message.notification?.title}');
}
