import { Routes, Route, Navigate } from 'react-router-dom';
import { Box } from '@mui/material';
import { useAuthStore } from './store/authStore';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import Watchlists from './pages/Watchlists';
import Consents from './pages/Consents';
import PushNotifications from './pages/PushNotifications';
import DataManagement from './pages/DataManagement';
import Payments from './pages/Payments';
import Layout from './components/Layout';

function App() {
  const { isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/users" element={<Users />} />
        <Route path="/watchlists" element={<Watchlists />} />
        <Route path="/consents" element={<Consents />} />
        <Route path="/push" element={<PushNotifications />} />
        <Route path="/data" element={<DataManagement />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default App;
