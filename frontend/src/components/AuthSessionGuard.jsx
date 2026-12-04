import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useToast } from './Toast';
import { AUTH_SESSION_INVALIDATED_EVENT, clearAuthStorage, getAuthToken } from '../utils/authSession';

const PUBLIC_PATHS = new Set(['/login', '/register', '/forgot-password']);

export default function AuthSessionGuard() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const handlingRef = useRef(false);

  useEffect(() => {
    const handleInvalidation = (event) => {
      if (handlingRef.current) return;
      handlingRef.current = true;
      const message = event.detail?.message || 'Phiên đăng nhập không còn hợp lệ.';
      clearAuthStorage({ preservePersistent: event.detail?.code === 'SESSION_REPLACED' });
      toast.warning(message);
      navigate('/login', { replace: true });
      window.setTimeout(() => { handlingRef.current = false; }, 0);
    };

    window.addEventListener(AUTH_SESSION_INVALIDATED_EVENT, handleInvalidation);
    return () => window.removeEventListener(AUTH_SESSION_INVALIDATED_EVENT, handleInvalidation);
  }, [navigate, toast]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token || PUBLIC_PATHS.has(location.pathname)) return;
    api.get('/auth/me').catch(() => {
      // Auth-related 401 responses are handled once by the global interceptor.
    });
  }, [location.pathname]);

  return null;
}
