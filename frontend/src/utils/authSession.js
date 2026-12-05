export const AUTH_SESSION_INVALIDATED_EVENT = 'auth:session-invalidated';

export const FORCED_LOGOUT_CODES = new Set([
  'SESSION_REPLACED',
  'ACCOUNT_INVALIDATED',
  'INVALID_TOKEN',
]);

const AUTH_STORAGE_KEYS = ['token', 'role', 'username', 'fullName', 'email'];
const TAB_AUTH_INITIALIZED_KEY = 'authTabInitialized';

export function isForcedLogoutCode(code) {
  return FORCED_LOGOUT_CODES.has(code);
}

function initializeTabAuth() {
  if (sessionStorage.getItem(TAB_AUTH_INITIALIZED_KEY) === '1') return;

  AUTH_STORAGE_KEYS.forEach((key) => {
    const value = localStorage.getItem(key);
    if (value !== null) sessionStorage.setItem(key, value);
  });
  sessionStorage.setItem(TAB_AUTH_INITIALIZED_KEY, '1');
}

export function getAuthValue(key, fallback = '') {
  initializeTabAuth();
  const val = sessionStorage.getItem(key);
  return val !== null && val !== '' ? val : fallback;
}

export function getAuthToken() {
  initializeTabAuth();
  return sessionStorage.getItem('token');
}

export function getAuthRole() {
  return getAuthValue('role', 'USER');
}

export function getAuthUsername() {
  return getAuthValue('username', '');
}

export function getAuthFullName() {
  return getAuthValue('fullName', '');
}

export function getAuthEmail() {
  return getAuthValue('email', '');
}

export function isRootAdmin() {
  return getAuthRole() === 'ADMIN' && getAuthUsername().toLowerCase() === 'admin';
}

export function saveAuthSession(data) {
  AUTH_STORAGE_KEYS.forEach((key) => {
    const value = data?.[key];
    if (value === undefined || value === null || value === '') {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
      return;
    }
    const normalized = String(value);
    localStorage.setItem(key, normalized);
    sessionStorage.setItem(key, normalized);
  });
  sessionStorage.setItem(TAB_AUTH_INITIALIZED_KEY, '1');
}

export function clearAuthStorage({ preservePersistent = false } = {}) {
  AUTH_STORAGE_KEYS.forEach((key) => sessionStorage.removeItem(key));
  sessionStorage.setItem(TAB_AUTH_INITIALIZED_KEY, '1');

  if (!preservePersistent) {
    AUTH_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  }
}
