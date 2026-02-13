import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  CircularProgress,
  Alert,
  TextField,
  InputAdornment,
} from '@mui/material';
import {
  Search as SearchIcon,
  Notifications as NotificationsIcon,
  NotificationsOff as NotificationsOffIcon,
} from '@mui/icons-material';
import { watchlistAPI } from '../services/api';
import { format } from 'date-fns';

function Watchlists() {
  const [watchlists, setWatchlists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetchWatchlists();
  }, []);

  const fetchWatchlists = async (searchQuery = '') => {
    try {
      setLoading(true);
      const response = await watchlistAPI.getAll({ search: searchQuery });
      setWatchlists(response.data.data || []);
      setError('');
    } catch (err) {
      setError('관심단지 목록을 불러오는데 실패했습니다.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // 디바운스 검색 (useEffect + cleanup 패턴)
  useEffect(() => {
    if (search === '') return;
    const timer = setTimeout(() => {
      fetchWatchlists(search);
    }, 500);
    return () => clearTimeout(timer);
  }, [search]);

  const handleSearch = (e) => {
    const value = e.target.value;
    setSearch(value);
    if (value === '') {
      fetchWatchlists('');
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={4}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom sx={{ fontWeight: 700 }}>
          관심단지 관리
        </Typography>
        <Typography variant="body2" color="textSecondary">
          전체 {watchlists.length}개의 관심단지
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* 검색 */}
      <Box sx={{ mb: 3 }}>
        <TextField
          placeholder="아파트명 또는 지역으로 검색"
          value={search}
          onChange={handleSearch}
          fullWidth
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
          sx={{ maxWidth: 400 }}
        />
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>
                회원
              </TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>
                아파트명
              </TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>
                지역
              </TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>
                면적
              </TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>
                알림 설정
              </TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>
                기준 가격
              </TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>
                등록일
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {watchlists.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                  {search
                    ? '검색 결과가 없습니다.'
                    : '등록된 관심단지가 없습니다.'}
                </TableCell>
              </TableRow>
            ) : (
              watchlists.map((item) => (
                <TableRow
                  key={item._id}
                  sx={{ '&:hover': { bgcolor: 'grey.50' } }}
                >
                  <TableCell>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {item.userId?.name || '-'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {item.userId?.email || '-'}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {item.apartmentName}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {item.region}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {item.area ? `${item.area}㎡` : '-'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      icon={
                        item.alertEnabled ? (
                          <NotificationsIcon />
                        ) : (
                          <NotificationsOffIcon />
                        )
                      }
                      label={item.alertEnabled ? '켜짐' : '꺼짐'}
                      color={item.alertEnabled ? 'primary' : 'default'}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    <Typography
                      variant="body2"
                      color={item.thresholdPrice ? 'primary' : 'text.secondary'}
                      sx={{ fontWeight: item.thresholdPrice ? 600 : 400 }}
                    >
                      {item.thresholdPrice
                        ? `${item.thresholdPrice.toLocaleString()}만원`
                        : '-'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {format(new Date(item.createdAt), 'yyyy-MM-dd HH:mm')}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* 통계 요약 */}
      {watchlists.length > 0 && (
        <Box sx={{ mt: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Paper sx={{ p: 2, flex: 1, minWidth: 200 }}>
            <Typography variant="caption" color="text.secondary">
              알림 켜진 관심단지
            </Typography>
            <Typography variant="h6" sx={{ mt: 1 }}>
              {watchlists.filter((w) => w.alertEnabled).length}개
            </Typography>
          </Paper>
          <Paper sx={{ p: 2, flex: 1, minWidth: 200 }}>
            <Typography variant="caption" color="text.secondary">
              기준 가격 설정됨
            </Typography>
            <Typography variant="h6" sx={{ mt: 1 }}>
              {watchlists.filter((w) => w.thresholdPrice > 0).length}개
            </Typography>
          </Paper>
          <Paper sx={{ p: 2, flex: 1, minWidth: 200 }}>
            <Typography variant="caption" color="text.secondary">
              오늘 등록된 관심단지
            </Typography>
            <Typography variant="h6" sx={{ mt: 1 }}>
              {
                watchlists.filter((w) => {
                  const today = new Date().setHours(0, 0, 0, 0);
                  const created = new Date(w.createdAt).setHours(0, 0, 0, 0);
                  return created === today;
                }).length
              }
              개
            </Typography>
          </Paper>
        </Box>
      )}
    </Box>
  );
}

export default Watchlists;
