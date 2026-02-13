import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  TextField,
  Button,
  RadioGroup,
  FormControlLabel,
  Radio,
  Alert,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Checkbox,
  InputAdornment,
  TablePagination,
} from '@mui/material';
import {
  Send as SendIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import { pushAPI, userAPI } from '../services/api';
import { format } from 'date-fns';

function PushNotifications() {
  const [type, setType] = useState('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  // 발송 이력
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyTotal, setHistoryTotal] = useState(0);

  // 특정 사용자 선택
  const [userSelectDialog, setUserSelectDialog] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userList, setUserList] = useState([]);
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [selectedUserNames, setSelectedUserNames] = useState([]);
  const [userListLoading, setUserListLoading] = useState(false);

  useEffect(() => {
    fetchHistory();
  }, [historyPage]);

  const fetchHistory = async () => {
    try {
      setHistoryLoading(true);
      const response = await pushAPI.getHistory({ page: historyPage + 1, limit: 10 });
      setHistory(response.data.data || []);
      setHistoryTotal(response.data.pagination?.total || 0);
    } catch (err) {
      console.error('Push history error:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!title || !body) {
      setSnackbar({ open: true, message: '제목과 내용을 입력해주세요.', severity: 'error' });
      return;
    }

    if (type === 'specific' && selectedUserIds.length === 0) {
      setSnackbar({ open: true, message: '발송 대상 사용자를 선택해주세요.', severity: 'error' });
      return;
    }

    setLoading(true);

    try {
      if (type === 'all') {
        await pushAPI.sendToAll({ title, body });
      } else {
        await pushAPI.sendToUsers({ title, body, userIds: selectedUserIds });
      }

      setSnackbar({ open: true, message: '푸시 알림이 발송되었습니다.', severity: 'success' });
      setTitle('');
      setBody('');
      setSelectedUserIds([]);
      setSelectedUserNames([]);
      fetchHistory();
    } catch (err) {
      setSnackbar({
        open: true,
        message: err.response?.data?.message || '푸시 발송에 실패했습니다.',
        severity: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  // 사용자 검색
  const handleUserSearch = async () => {
    if (!userSearch.trim()) return;
    setUserListLoading(true);
    try {
      const response = await userAPI.getUsers({ search: userSearch, limit: 20 });
      setUserList(response.data.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setUserListLoading(false);
    }
  };

  const toggleUser = (user) => {
    const idx = selectedUserIds.indexOf(user._id);
    if (idx >= 0) {
      setSelectedUserIds(selectedUserIds.filter((id) => id !== user._id));
      setSelectedUserNames(selectedUserNames.filter((n) => n !== user.name));
    } else {
      setSelectedUserIds([...selectedUserIds, user._id]);
      setSelectedUserNames([...selectedUserNames, user.name || user.email]);
    }
  };

  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 700 }}>
        푸시 알림 발송
      </Typography>

      <Paper sx={{ p: 3, mt: 2 }}>
        <Box component="form" onSubmit={handleSubmit}>
          <Typography variant="h6" gutterBottom>발송 대상</Typography>
          <RadioGroup value={type} onChange={(e) => setType(e.target.value)} sx={{ mb: 2 }}>
            <FormControlLabel value="all" control={<Radio />} label="전체 사용자" />
            <FormControlLabel value="specific" control={<Radio />} label="특정 사용자" />
          </RadioGroup>

          {type === 'specific' && (
            <Box sx={{ mb: 2, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
              <Button variant="outlined" size="small" onClick={() => setUserSelectDialog(true)}>
                사용자 선택 ({selectedUserIds.length}명)
              </Button>
              {selectedUserNames.length > 0 && (
                <Box sx={{ mt: 1, display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                  {selectedUserNames.map((name, i) => (
                    <Chip key={i} label={name} size="small" onDelete={() => {
                      setSelectedUserIds(selectedUserIds.filter((_, idx) => idx !== i));
                      setSelectedUserNames(selectedUserNames.filter((_, idx) => idx !== i));
                    }} />
                  ))}
                </Box>
              )}
            </Box>
          )}

          <TextField
            fullWidth
            label="제목"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            sx={{ mb: 2 }}
            required
          />

          <TextField
            fullWidth
            label="내용"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            multiline
            rows={4}
            sx={{ mb: 3 }}
            required
          />

          <Button type="submit" variant="contained" size="large" startIcon={<SendIcon />} disabled={loading}>
            {loading ? '발송 중...' : '푸시 발송'}
          </Button>
        </Box>
      </Paper>

      {/* 발송 이력 */}
      <Paper sx={{ p: 3, mt: 3 }}>
        <Typography variant="h6" gutterBottom sx={{ fontWeight: 600 }}>
          발송 이력
        </Typography>
        {historyLoading ? (
          <Box display="flex" justifyContent="center" p={3}><CircularProgress size={24} /></Box>
        ) : history.length === 0 ? (
          <Typography color="textSecondary">발송 이력이 없습니다.</Typography>
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>제목</TableCell>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>대상</TableCell>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>성공/실패</TableCell>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>발송자</TableCell>
                    <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>발송일</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {history.map((item) => (
                    <TableRow key={item._id} sx={{ '&:hover': { bgcolor: 'grey.50' } }}>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>{item.title}</Typography>
                        <Typography variant="caption" color="text.secondary">{item.body?.substring(0, 50)}{item.body?.length > 50 ? '...' : ''}</Typography>
                      </TableCell>
                      <TableCell>
                        <Chip label={item.type === 'all' ? '전체' : `${item.targetUsers?.length || 0}명`} size="small" />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          <span style={{ color: '#4CAF50' }}>{item.sentCount || 0}</span>
                          {' / '}
                          <span style={{ color: '#f44336' }}>{item.failCount || 0}</span>
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {item.sentBy?.name || item.sentBy?.email || '-'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {item.sentAt ? format(new Date(item.sentAt), 'yyyy-MM-dd HH:mm') : '-'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={historyTotal}
              page={historyPage}
              onPageChange={(_, p) => setHistoryPage(p)}
              rowsPerPage={10}
              rowsPerPageOptions={[10]}
              labelRowsPerPage="페이지당"
            />
          </>
        )}
      </Paper>

      {/* 사용자 선택 다이얼로그 */}
      <Dialog open={userSelectDialog} onClose={() => setUserSelectDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>발송 대상 사용자 선택</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', gap: 1, mb: 2, mt: 1 }}>
            <TextField
              fullWidth
              size="small"
              placeholder="이름 또는 이메일로 검색"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleUserSearch()}
              InputProps={{
                startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment>,
              }}
            />
            <Button variant="contained" onClick={handleUserSearch} disabled={userListLoading}>
              검색
            </Button>
          </Box>
          {userListLoading ? (
            <Box display="flex" justifyContent="center" p={2}><CircularProgress size={24} /></Box>
          ) : (
            <List dense sx={{ maxHeight: 300, overflow: 'auto' }}>
              {userList.map((user) => (
                <ListItem key={user._id} disablePadding>
                  <ListItemButton onClick={() => toggleUser(user)} dense>
                    <Checkbox edge="start" checked={selectedUserIds.includes(user._id)} tabIndex={-1} disableRipple />
                    <ListItemText
                      primary={user.name || user.email}
                      secondary={user.email}
                    />
                  </ListItemButton>
                </ListItem>
              ))}
              {userList.length === 0 && <Typography color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>검색 결과가 없습니다</Typography>}
            </List>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            선택된 사용자: {selectedUserIds.length}명
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUserSelectDialog(false)}>닫기</Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      >
        <Alert onClose={() => setSnackbar({ ...snackbar, open: false })} severity={snackbar.severity} sx={{ width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default PushNotifications;
