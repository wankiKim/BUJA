import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:firebase_core/firebase_core.dart';

import 'providers/auth_provider.dart';
import 'providers/subscription_provider.dart';
import 'providers/theme_provider.dart';
import 'screens/auth/login_screen.dart';
import 'screens/auth/register_screen.dart';
import 'screens/home/main_screen.dart';
import 'screens/subscription/subscription_screen.dart';
import 'screens/onboarding/onboarding_screen.dart';
import 'screens/compare/compare_screen.dart';
import 'screens/notification/notification_center_screen.dart';
import 'screens/splash/splash_screen.dart';
import 'services/push_notification_service.dart';
import 'utils/error_reporter.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // 에러 리포팅 초기화
  ErrorReporter().initialize();

  // 환경 변수 로드
  await dotenv.load(fileName: '.env');

  // Firebase 초기화 (웹에서는 스킵)
  if (!kIsWeb) {
    try {
      await Firebase.initializeApp();
      debugPrint('Firebase 초기화 성공');
      await PushNotificationService().initialize();
    } catch (e) {
      debugPrint('Firebase 초기화 실패: $e');
      debugPrint('Firebase 없이 앱을 실행합니다.');
    }
  }

  // 온보딩 완료 여부 확인
  final prefs = await SharedPreferences.getInstance();
  final onboardingComplete = prefs.getBool('onboarding_complete') ?? false;

  runApp(MyApp(showOnboarding: !onboardingComplete));
}

class MyApp extends StatelessWidget {
  final bool showOnboarding;
  const MyApp({super.key, this.showOnboarding = false});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AuthProvider()),
        ChangeNotifierProvider(create: (_) => SubscriptionProvider()),
        ChangeNotifierProvider(create: (_) => ThemeProvider()),
      ],
      child: Consumer<ThemeProvider>(
        builder: (context, themeProvider, _) {
          return MaterialApp(
            title: '부동산 AI 투자분석',
            debugShowCheckedModeBanner: false,
            navigatorKey: PushNotificationService.navigatorKey,
            themeMode: themeProvider.themeMode,
            theme: ThemeData(
              colorScheme: ColorScheme.fromSeed(
                seedColor: const Color(0xFF2196F3),
                brightness: Brightness.light,
              ),
              useMaterial3: true,
              appBarTheme: const AppBarTheme(
                centerTitle: true,
                elevation: 0,
              ),
            ),
            darkTheme: ThemeData(
              colorScheme: ColorScheme.fromSeed(
                seedColor: const Color(0xFF2196F3),
                brightness: Brightness.dark,
              ),
              useMaterial3: true,
              appBarTheme: const AppBarTheme(
                centerTitle: true,
                elevation: 0,
              ),
            ),
            routes: {
              '/login': (context) => const LoginScreen(),
              '/register': (context) => const RegisterScreen(),
              '/home': (context) => const MainScreen(),
              '/subscription': (context) => const SubscriptionScreen(),
              '/compare': (context) => const CompareScreen(),
              '/notifications': (context) => const NotificationCenterScreen(),
            },
            home: showOnboarding
                ? const OnboardingScreen()
                : const SplashScreen(),
          );
        },
      ),
    );
  }
}
