import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

class MapViewScreen extends StatefulWidget {
  final String? apartmentName;
  final String? region;
  final double? latitude;
  final double? longitude;

  const MapViewScreen({
    super.key,
    this.apartmentName,
    this.region,
    this.latitude,
    this.longitude,
  });

  @override
  State<MapViewScreen> createState() => _MapViewScreenState();
}

class _MapViewScreenState extends State<MapViewScreen> {
  late final MapController _mapController;
  late final LatLng _center;
  final double _defaultZoom = 16.0;

  @override
  void initState() {
    super.initState();
    _mapController = MapController();

    // 좌표가 있으면 사용, 없으면 서울 시청 기본값
    if (widget.latitude != null && widget.longitude != null) {
      _center = LatLng(widget.latitude!, widget.longitude!);
    } else {
      _center = const LatLng(37.5665, 126.9780);
    }
  }

  void _openExternalMap(String type) {
    final name = widget.apartmentName ?? '';
    final region = widget.region ?? '';
    final query = '$region $name'.trim();
    final lat = widget.latitude;
    final lng = widget.longitude;

    Uri? uri;
    switch (type) {
      case 'naver':
        if (lat != null && lng != null) {
          uri = Uri.parse(
              'nmap://place?lat=$lat&lng=$lng&name=${Uri.encodeComponent(name)}&appname=com.buja.app');
        } else {
          uri = Uri.parse(
              'nmap://search?query=${Uri.encodeComponent(query)}&appname=com.buja.app');
        }
        break;
      case 'kakao':
        if (lat != null && lng != null) {
          uri = Uri.parse('kakaomap://look?p=$lat,$lng');
        } else {
          uri = Uri.parse(
              'kakaomap://search?q=${Uri.encodeComponent(query)}');
        }
        break;
    }

    if (uri != null) {
      launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    final hasCoords = widget.latitude != null && widget.longitude != null;
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(
        title: Text(widget.apartmentName ?? '지도'),
      ),
      body: Column(
        children: [
          // 좌표 없을 때 안내
          if (!hasCoords)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              color: Colors.orange.shade50,
              child: Row(
                children: [
                  Icon(Icons.info_outline, size: 18, color: Colors.orange.shade700),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '정확한 위치 정보가 없어 기본 지도를 표시합니다.',
                      style: TextStyle(fontSize: 13, color: Colors.orange.shade800),
                    ),
                  ),
                ],
              ),
            ),

          // 지도
          Expanded(
            child: FlutterMap(
              mapController: _mapController,
              options: MapOptions(
                initialCenter: _center,
                initialZoom: hasCoords ? _defaultZoom : 11.0,
              ),
              children: [
                // OpenStreetMap 타일
                TileLayer(
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'com.buja.app',
                ),

                // 마커
                if (hasCoords)
                  MarkerLayer(
                    markers: [
                      Marker(
                        point: _center,
                        width: 200,
                        height: 80,
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            // 아파트명 라벨
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 10, vertical: 5),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(8),
                                border: Border.all(
                                    color: theme.primaryColor, width: 2),
                                boxShadow: [
                                  BoxShadow(
                                    color: Colors.black.withAlpha(40),
                                    blurRadius: 6,
                                    offset: const Offset(0, 2),
                                  ),
                                ],
                              ),
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    widget.apartmentName ?? '',
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.bold,
                                      color: Color(0xFF1a1a2e),
                                    ),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  if (widget.region != null)
                                    Text(
                                      widget.region!,
                                      style: TextStyle(
                                        fontSize: 10,
                                        color: Colors.grey.shade600,
                                      ),
                                    ),
                                ],
                              ),
                            ),
                            // 마커 핀
                            Icon(
                              Icons.location_on,
                              color: theme.primaryColor,
                              size: 32,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
              ],
            ),
          ),

          // 하단: 외부 앱 열기 버튼
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: theme.scaffoldBackgroundColor,
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withAlpha(25),
                  blurRadius: 4,
                  offset: const Offset(0, -2),
                ),
              ],
            ),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _openExternalMap('naver'),
                    icon: const Icon(Icons.map_outlined, size: 18),
                    label: const Text('네이버지도'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.green.shade700,
                      side: BorderSide(color: Colors.green.shade300),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _openExternalMap('kakao'),
                    icon: const Icon(Icons.place_outlined, size: 18),
                    label: const Text('카카오맵'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.amber.shade800,
                      side: BorderSide(color: Colors.amber.shade300),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
