import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import Layout from './components/Layout';
import AdminLayout from './components/AdminLayout';
import LoginPage from './pages/LoginPage';
import ScanPage from './pages/ScanPage';
import SubjectsPage from './pages/admin/SubjectsPage';
import ClassesPage from './pages/admin/ClassesPage';
import UsersPage from './pages/admin/UsersPage';
import RegisterPage from './pages/RegisterPage';
import DashboardOverview from './pages/DashboardPage';
import AttendanceHistoryPage from './pages/admin/AttendanceHistoryPage';
import SessionsPage from './pages/admin/SessionsPage';
import SchedulesPage from './pages/admin/SchedulesPage';
import HomePage from './pages/HomePage';
import NotificationsPage from './pages/admin/NotificationsPage';
import UserNotificationsPage from './pages/NotificationsPage';
import { ConfirmDialogProvider } from './components/ConfirmDialog';
import Profile from './components/Profile';
import MyAttendanceHistoryPage from './pages/MyAttendanceHistoryPage';
import MyClassesPage from './pages/MyClassesPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import AuthSessionGuard from './components/AuthSessionGuard';
import { getAuthToken } from './utils/authSession';

import './styles/global.css';

function PrivateRoute({ children }) {
    const token = getAuthToken();
    return token ? children : <Navigate to="/login" replace />;
}

function AdminRoute({ children }) {
    const token = getAuthToken();
    const role  = localStorage.getItem('role');
    if (!token) return <Navigate to="/login" replace />;
    if (role !== 'ADMIN') return <Navigate to="/scan" replace />;
    return children;
}

export default function App() {
    return (
        <BrowserRouter>
            <ToastProvider>
                <AuthSessionGuard />
                <ConfirmDialogProvider>
                    <Routes>
                        <Route path="/login" element={<LoginPage />} />

                        <Route path="/register" element={<RegisterPage />} />

                        <Route path="/home" element={
                            <PrivateRoute>
                                <HomePage />
                            </PrivateRoute>
                        } />

                        <Route path="/scan" element={
                            <PrivateRoute>
                                <Layout>
                                    <ScanPage />
                                </Layout>
                            </PrivateRoute>
                        } />

                        <Route path="/attendance-history" element={
    <PrivateRoute>
   
            <MyAttendanceHistoryPage />
    </PrivateRoute>
} />

                        <Route path="/my-classes" element={
                            <PrivateRoute>
                                <MyClassesPage />
                            </PrivateRoute>
                        } />

                        <Route path="/user/notifications" element={
                            <PrivateRoute>
                                <UserNotificationsPage />
                            </PrivateRoute>
                        } />

                        <Route path="/profile" element={
    <PrivateRoute>
        <Profile />
    </PrivateRoute>
} />
<Route path="/forgot-password" element={<ForgotPasswordPage />} />
                        <Route path="/admin/*" element={
                            <AdminRoute>
                                <Layout>
                                    <AdminLayout>
                                        <Routes>
                                            <Route path="schedules" element={<SchedulesPage />} />
                                            <Route path="sessions" element={<SessionsPage />} />
                                            <Route path="attendance" element={<AttendanceHistoryPage />} />
                                            <Route path="dashboard" element={<DashboardOverview />} />
                                            <Route path="subjects"  element={<SubjectsPage />} />
                                            <Route path="classes"   element={<ClassesPage />} />
                                            <Route path="users"     element={<UsersPage />} />
                                            <Route index element={<Navigate to="dashboard" replace />} />
                                            <Route path="notifications" element={<NotificationsPage />} />
                                        </Routes>
                                    </AdminLayout>
                                </Layout>
                            </AdminRoute>
                        } />

                        <Route path="/" element={<Navigate to="/home" replace />} />
                    </Routes>
                </ConfirmDialogProvider>
            </ToastProvider>
        </BrowserRouter>
    );
}

