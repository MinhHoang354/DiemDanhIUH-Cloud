const STORAGE_KEY = 'app_server_origin';
const DEFAULT_NATIVE_ORIGIN = process.env.REACT_APP_API_ORIGIN || 'http://192.168.1.28:8080';

export function isNativeApp() {
    if (typeof window === 'undefined') return false;
    const proto = window.location?.protocol || '';
    return proto === 'capacitor:' || proto === 'ionic:' || Boolean(window.Capacitor?.isNativePlatform?.());
}

export function normalizeServerOrigin(raw) {
    const trimmed = String(raw || '').trim().replace(/\/+$/, '');
    if (!trimmed) return '';
    if (!/^https?:\/\//i.test(trimmed)) {
        return `http://${trimmed}`;
    }
    return trimmed;
}

export function getSavedServerOrigin() {
    try {
        return normalizeServerOrigin(localStorage.getItem(STORAGE_KEY) || '');
    } catch {
        return '';
    }
}

export function setSavedServerOrigin(origin) {
    const normalized = normalizeServerOrigin(origin);
    try {
        if (normalized) localStorage.setItem(STORAGE_KEY, normalized);
        else localStorage.removeItem(STORAGE_KEY);
    } catch {
        // ignore storage errors
    }
    return normalized;
}

export function getApiOrigin() {
    if (process.env.REACT_APP_COMMERCIAL === '1' && process.env.REACT_APP_API_ORIGIN) {
        return normalizeServerOrigin(process.env.REACT_APP_API_ORIGIN);
    }
    const saved = getSavedServerOrigin();
    if (saved) return saved;
    if (process.env.REACT_APP_API_ORIGIN) {
        return normalizeServerOrigin(process.env.REACT_APP_API_ORIGIN);
    }
    if (isNativeApp()) {
        return normalizeServerOrigin(DEFAULT_NATIVE_ORIGIN);
    }
    if (typeof window !== 'undefined' && window.location?.hostname) {
        return `${window.location.protocol}//${window.location.hostname}:8080`;
    }
    return 'http://localhost:8080';
}
