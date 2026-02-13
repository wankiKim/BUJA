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
  IconButton,
  CircularProgress,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Switch,
  FormControlLabel,
  Snackbar,
  TablePagination,
  InputAdornment,
  Tabs,
  Tab,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
  WorkspacePremium as PremiumIcon,
} from '@mui/icons-material';
import { userAPI, subscriptionAPI } from '../services/api';
import { format } from 'date-fns';

function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  // 페이지네이션
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  // 검색 & 필터
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('all'); // all, free, gold, vip

  // 수정 다이얼로그
  const [editDialog, setEditDialog] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    role: 'user',
    isActive: true,
  });

  // 등급 변경 다이얼로그
  const [tierDialog, setTierDialog] = useState(false);
  const [tierUser, setTierUser] = useState(null);
  const [newTier, setNewTier] = useState('free');

  // 삭제(상태전환) 다이얼로그
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deletingUser, setDeletingUser] = useState(null);

  useEffect(() => {
    fetchUsers();
  }, [page, rowsPerPage]);

  // 검색 디바운스
  useEffect(() => {
    if (search === '') {
      fetchUsers();
      return;
    }
    const timer = setTimeout(() => fetchUsers(), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await userAPI.getUsers({
        page: page + 1,
        limit: rowsPerPage,
        search: search || undefined,
      });
      setUsers(response.data.data || []);
      setTotalCount(response.data.pagination?.total || 0);
      setError('');
    } catch (err) {
      setError('회원 목록을 불러오는데 실패했습니다.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // 필터링된 사용자
  const filteredUsers = tierFilter === 'all'
    ? users
    : users.filter((u) => {
        const userTier = u.membership?.tier || 'free';
        return userTier === tierFilter;
      });

  const getTierLabel = (user) => {
    const tier = user.membership?.tier || 'free';
    const labels = { free: '무료', gold: '골드', vip: 'VIP' };
    return labels[tier] || '무료';
  };

  const getTierColor = (user) => {
    const tier = user.membership?.tier || 'free';
    if (tier === 'vip') return 'error';
    if (tier === 'gold') return 'warning';
    return 'default';
  };

  // 수정 다이얼로그
  const handleEditClick = (user) => {
    setEditingUser(user);
    setEditForm({
      name: user.name || '',
      phone: user.phone || '',
      role: user.role || 'user',
      isActive: user.isActive !== false,
    });
    setEditDialog(true);
  };

  const handleEditClose = () => {
    setEditDialog(false);
    setEditingUser(null);
  };

  const handleEditSubmit = async () => {
    try {
      await userAPI.updateUser(editingUser._id, editForm);
      await fetchUsers();
      handleEditClose();
      setSnackbar({ open: true, message: '회원 정보가 수정되었습니다.', severity: 'success' });
    } catch (err) {
      setSnackbar({ open: true, message: '회원 수정에 실패했습니다.', severity: 'error' });
    }
  };

  // 등급 변경
  const handleTierClick = (user) => {
    setTierUser(user);
    setNewTier(user.membership?.tier || 'free');
    setTierDialog(true);
  };

  const handleTierClose = () => {
    setTierDialog(false);
    setTierUser(null);
  };

  const handleTierSubmit = async () => {
    try {
      await subscriptionAPI.updateTier(tierUser._id, { tier: newTier });
      await fetchUsers();
      handleTierClose();
      const tierName = { free: '무료', gold: '골드', vip: 'VIP' }[newTier];
      setSnackbar({ open: true, message: `${tierUser.name}님의 등급이 ${tierName}(으)로 변경되었습니다.`, severity: 'success' });
    } catch (err) {
      setSnackbar({ open: true, message: '등급 변경에 실패했습니다.', severity: 'error' });
    }
  };

  // 상태 전환
  const handleDeleteClick = (user) => {
    setDeletingUser(user);
    setDeleteDialog(true);
  };

  const handleDeleteClose = () => {
    setDeleteDialog(false);
    setDeletingUser(null);
  };

  const handleDeleteConfirm = async () => {
    try {
      const newStatus = !deletingUser.isActive;
      await userAPI.updateUser(deletingUser._id, { isActive: newStatus });
      setUsers(users.map((u) => u._id === deletingUser._id ? { ...u, isActive: newStatus } : u));
      handleDeleteClose();
      setSnackbar({
        open: true,
        message: newStatus ? '회원이 활성화되었습니다.' : '회원이 비활성화되었습니다.',
        severity: 'success',
      });
    } catch (err) {
      setSnackbar({ open: true, message: '회원 상태 변경에 실패했습니다.', severity: 'error' });
    }
  };

  return (
    <Box>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom sx={{ fontWeight: 700 }}>
          회원 관리
        </Typography>
        <Typography variant="body2" color="textSecondary">
          전체 {totalCount}명의 회원
        </Typography>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {/* 검색 + 필터 */}
      <Box sx={{ mb: 3, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField
          placeholder="이메일 또는 이름으로 검색"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          InputProps={{
            startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment>,
          }}
          sx={{ minWidth: 300 }}
          size="small"
        />
        <Tabs
          value={tierFilter}
          onChange={(_, v) => setTierFilter(v)}
          textColor="primary"
          indicatorColor="primary"
          sx={{ minHeight: 36 }}
        >
          <Tab label="전체" value="all" sx={{ minHeight: 36, py: 0 }} />
          <Tab label="무료" value="free" sx={{ minHeight: 36, py: 0 }} />
          <Tab label="골드" value="gold" sx={{ minHeight: 36, py: 0 }} />
          <Tab label="VIP" value="vip" sx={{ minHeight: 36, py: 0 }} />
        </Tabs>
      </Box>

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>이메일</TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>이름</TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>전화번호</TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>역할</TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>등급</TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>상태</TableCell>
              <TableCell sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>가입일</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, bgcolor: 'grey.50' }}>작업</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} align="center" sx={{ py: 4 }}>
                  <CircularProgress size={24} />
                </TableCell>
              </TableRow>
            ) : filteredUsers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} align="center" sx={{ py: 4 }}>
                  {search ? '검색 결과가 없습니다.' : '등록된 회원이 없습니다.'}
                </TableCell>
              </TableRow>
            ) : (
              filteredUsers.map((user) => (
                <TableRow key={user._id} sx={{ '&:hover': { bgcolor: 'grey.50' } }}>
                  <TableCell sx={{ fontWeight: 500 }}>{user.email}</TableCell>
                  <TableCell>{user.name}</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>{user.phone || '-'}</TableCell>
                  <TableCell>
                    <Chip
                      label={user.role === 'superadmin' ? '슈퍼관리자' : user.role === 'admin' ? '관리자' : '사용자'}
                      color={user.role === 'admin' || user.role === 'superadmin' ? 'primary' : 'default'}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={getTierLabel(user)}
                      color={getTierColor(user)}
                      size="small"
                      onClick={() => handleTierClick(user)}
                      sx={{ cursor: 'pointer' }}
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={user.isActive ? '활성' : '비활성'}
                      color={user.isActive ? 'success' : 'default'}
                      size="small"
                    />
                  </TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>
                    {format(new Date(user.createdAt), 'yyyy-MM-dd')}
                  </TableCell>
                  <TableCell align="right">
                    <IconButton size="small" color="primary" onClick={() => handleEditClick(user)} title="수정">
                      <EditIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" onClick={() => handleTierClick(user)} title="등급 변경" color="warning">
                      <PremiumIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      color={user.isActive ? 'error' : 'success'}
                      onClick={() => handleDeleteClick(user)}
                      title={user.isActive ? '비활성화' : '활성화'}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={totalCount}
          page={page}
          onPageChange={(_, p) => setPage(p)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
          rowsPerPageOptions={[10, 20, 50]}
          labelRowsPerPage="페이지당"
        />
      </TableContainer>

      {/* 수정 다이얼로그 */}
      <Dialog open={editDialog} onClose={handleEditClose} maxWidth="sm" fullWidth>
        <DialogTitle>회원 정보 수정</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField label="이메일" value={editingUser?.email || ''} disabled fullWidth />
            <TextField label="이름" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} fullWidth />
            <TextField label="전화번호" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} fullWidth />
            <FormControl fullWidth>
              <InputLabel>역할</InputLabel>
              <Select value={editForm.role} label="역할" onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}>
                <MenuItem value="user">사용자</MenuItem>
                <MenuItem value="admin">관리자</MenuItem>
              </Select>
            </FormControl>
            <FormControlLabel
              control={<Switch checked={editForm.isActive} onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })} />}
              label="활성 상태"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleEditClose}>취소</Button>
          <Button onClick={handleEditSubmit} variant="contained">저장</Button>
        </DialogActions>
      </Dialog>

      {/* 등급 변경 다이얼로그 */}
      <Dialog open={tierDialog} onClose={handleTierClose} maxWidth="xs" fullWidth>
        <DialogTitle>회원 등급 변경</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              <strong>{tierUser?.name}</strong> ({tierUser?.email})
            </Typography>
            <FormControl fullWidth>
              <InputLabel>등급</InputLabel>
              <Select value={newTier} label="등급" onChange={(e) => setNewTier(e.target.value)}>
                <MenuItem value="free">무료 (10회/일)</MenuItem>
                <MenuItem value="gold">골드 (30회/일, ₩3,000)</MenuItem>
                <MenuItem value="vip">VIP (100회/일, ₩10,000)</MenuItem>
              </Select>
            </FormControl>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleTierClose}>취소</Button>
          <Button onClick={handleTierSubmit} variant="contained" color="warning">변경</Button>
        </DialogActions>
      </Dialog>

      {/* 상태 전환 확인 다이얼로그 */}
      <Dialog open={deleteDialog} onClose={handleDeleteClose}>
        <DialogTitle>회원 {deletingUser?.isActive ? '비활성화' : '활성화'}</DialogTitle>
        <DialogContent>
          <Typography>
            <strong>{deletingUser?.email}</strong> 회원을 {deletingUser?.isActive ? '비활성화' : '활성화'}하시겠습니까?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleDeleteClose}>취소</Button>
          <Button onClick={handleDeleteConfirm} color={deletingUser?.isActive ? 'error' : 'success'} variant="contained">
            {deletingUser?.isActive ? '비활성화' : '활성화'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      >
        <Alert onClose={() => setSnackbar({ ...snackbar, open: false })} severity={snackbar.severity} sx={{ width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default Users;
