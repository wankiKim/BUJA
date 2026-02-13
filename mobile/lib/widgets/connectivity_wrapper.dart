import 'dart:async';
import 'dart:io';
import 'package:flutter/material.dart';

class ConnectivityWrapper extends StatefulWidget {
  final Widget child;
  const ConnectivityWrapper({super.key, required this.child});

  @override
  State<ConnectivityWrapper> createState() => _ConnectivityWrapperState();
}

class _ConnectivityWrapperState extends State<ConnectivityWrapper> {
  bool _isOffline = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _checkConnectivity();
    _timer = Timer.periodic(const Duration(seconds: 10), (_) => _checkConnectivity());
  }

  Future<void> _checkConnectivity() async {
    try {
      final result = await InternetAddress.lookup('google.com').timeout(const Duration(seconds: 3));
      if (mounted) {
        setState(() => _isOffline = result.isEmpty || result[0].rawAddress.isEmpty);
      }
    } catch (_) {
      if (mounted) setState(() => _isOffline = true);
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        if (_isOffline)
          MaterialBanner(
            content: const Text('인터넷 연결이 끊어졌습니다', style: TextStyle(color: Colors.white)),
            backgroundColor: Colors.red,
            leading: const Icon(Icons.wifi_off, color: Colors.white),
            actions: [
              TextButton(
                onPressed: _checkConnectivity,
                child: const Text('재시도', style: TextStyle(color: Colors.white)),
              ),
            ],
          ),
        Expanded(child: widget.child),
      ],
    );
  }
}
