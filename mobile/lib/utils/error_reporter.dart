import 'dart:async';
import 'package:flutter/foundation.dart';

/// 간이 에러 리포터
/// 프로덕션에서 Sentry/Crashlytics로 교체 가능
class ErrorReporter {
  static final ErrorReporter _instance = ErrorReporter._internal();
  factory ErrorReporter() => _instance;
  ErrorReporter._internal();

  /// 앱 전체 에러 캐치 설정
  void initialize() {
    // Flutter 프레임워크 에러
    FlutterError.onError = (details) {
      FlutterError.presentError(details);
      _reportError(details.exception, details.stack);
    };

    // Dart 비동기 에러
    PlatformDispatcher.instance.onError = (error, stack) {
      _reportError(error, stack);
      return true;
    };
  }

  /// 수동 에러 리포트
  void report(dynamic error, [StackTrace? stackTrace]) {
    _reportError(error, stackTrace);
  }

  void _reportError(dynamic error, StackTrace? stackTrace) {
    // 개발 환경에서는 콘솔 출력
    if (kDebugMode) {
      debugPrint('[ErrorReporter] $error');
      if (stackTrace != null) {
        debugPrint(stackTrace.toString());
      }
      return;
    }

    // 프로덕션: Sentry 등 연동 시 여기에 추가
    // Sentry.captureException(error, stackTrace: stackTrace);
  }

  /// runZonedGuarded로 앱 실행 감싸기
  static void runApp(void Function() appRunner) {
    final reporter = ErrorReporter();
    reporter.initialize();

    runZonedGuarded(
      appRunner,
      (error, stackTrace) {
        reporter._reportError(error, stackTrace);
      },
    );
  }
}
