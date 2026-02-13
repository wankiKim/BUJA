import 'package:flutter/material.dart';
import '../search/search_screen.dart';
import '../watchlist/watchlist_screen.dart';
import '../profile/profile_screen.dart';
import '../history/analysis_history_screen.dart';
import '../../widgets/connectivity_wrapper.dart';

class MainScreen extends StatefulWidget {
  const MainScreen({super.key});

  /// 자식 위젯에서 탭 전환을 위해 사용
  static void switchTab(BuildContext context, int index) {
    final state = context.findAncestorStateOfType<_MainScreenState>();
    state?._switchTab(index);
  }

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> {
  int _currentIndex = 0;

  void _switchTab(int index) {
    setState(() {
      _currentIndex = index;
    });
  }

  final List<Widget> _screens = const [
    SearchScreen(),
    WatchlistScreen(),
    AnalysisHistoryScreen(),
    ProfileScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    return ConnectivityWrapper(
      child: Scaffold(
        body: IndexedStack(
          index: _currentIndex,
          children: _screens,
        ),
        bottomNavigationBar: BottomNavigationBar(
          currentIndex: _currentIndex,
          onTap: (index) {
            setState(() {
              _currentIndex = index;
            });
          },
          items: const [
            BottomNavigationBarItem(
              icon: Icon(Icons.search),
              label: '검색',
            ),
            BottomNavigationBarItem(
              icon: Icon(Icons.favorite),
              label: '관심단지',
            ),
            BottomNavigationBarItem(
              icon: Icon(Icons.history),
              label: '분석이력',
            ),
            BottomNavigationBarItem(
              icon: Icon(Icons.person),
              label: '내 정보',
            ),
          ],
          selectedItemColor: Theme.of(context).primaryColor,
          unselectedItemColor: Colors.grey,
          type: BottomNavigationBarType.fixed,
        ),
      ),
    );
  }
}
