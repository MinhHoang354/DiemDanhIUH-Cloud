import axios from 'axios';
import {
    AUTH_SESSION_INVALIDATED_EVENT,
    getAuthToken,
    isForcedLogoutCode,
} from '../utils/authSession';
import { getApiOrigin } from '../utils/serverConfig';

const api = axios.create({
    baseURL: `${getApiOrigin()}/api`,
});

api.interceptors.request.use(config => {
    const origin = getApiOrigin();
    api.defaults.baseURL = `${origin}/api`;
    config.baseURL = `${origin}/api`;
    const token = getAuthToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

api.interceptors.response.use(
    response => response,
    error => {
        const code = error.response?.data?.code;
        const message = error.response?.data?.message;
        if (error.response?.status === 401 && isForcedLogoutCode(code) && getAuthToken()) {
            window.dispatchEvent(new CustomEvent(AUTH_SESSION_INVALIDATED_EVENT, {
                detail: { code, message },
            }));
        }
        return Promise.reject(error);
    }
);

export default api;
