import { useEffect, useRef, useCallback } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { getAuthToken } from '../utils/authSession';
import { getApiOrigin } from '../utils/serverConfig';

export function useWebSocket(onMessage, onScanMessage) {
    const clientRef      = useRef(null);
    const connectedRef   = useRef(false);
    const onMessageRef   = useRef(onMessage);      // ← giữ ref, không re-effect
    const onScanMsgRef   = useRef(onScanMessage);  // ← giữ ref, không re-effect

    // Cập nhật ref mỗi render mà KHÔNG trigger useEffect
    useEffect(() => { onMessageRef.current  = onMessage;    }, [onMessage]);
    useEffect(() => { onScanMsgRef.current  = onScanMessage;}, [onScanMessage]);

    useEffect(() => {
        const wsOrigin = getApiOrigin();
        const client = new Client({
            webSocketFactory: () => new SockJS(`${wsOrigin}/ws`),
            beforeConnect: async () => { client.connectHeaders = { Authorization: 'Bearer ' + (getAuthToken() || '') }; },
            reconnectDelay: 5000,
            onConnect: () => {
                connectedRef.current = true;

                client.subscribe('/user/queue/face/result', (message) => {
                    const data = JSON.parse(message.body);
                    onMessageRef.current?.(data);
                });

                client.subscribe('/user/queue/face/scan-result', (message) => {
                    const data = JSON.parse(message.body);
                    onScanMsgRef.current?.(data);
                });
            },
            onDisconnect: () => {
                connectedRef.current = false;
            },
            onStompError: (frame) => {
                connectedRef.current = false;
                console.error('STOMP error:', frame);
            },
        });

        client.activate();
        clientRef.current = client;

        return () => {
            connectedRef.current = false;
            client.deactivate();
        };
    }, []); // ← dependency array rỗng, chỉ chạy 1 lần

    const sendFrame = useCallback((image, sessionId) => {
    const client = clientRef.current;
    if (!client || !connectedRef.current || !client.connected) return;
    try {
        client.publish({
            destination: '/app/face/stream',
            body: JSON.stringify({
                image,
                sessionId: sessionId || null,
            }),
        });
        } catch (err) {
            console.warn('sendFrame failed:', err.message);
            connectedRef.current = false;
        }
}, []);

    const sendScanFrame = useCallback((image) => {
        const client = clientRef.current;
        if (!client || !connectedRef.current || !client.connected) {
            return;
        }
        try {
            client.publish({
                destination: '/app/face/scan',
                body: JSON.stringify({ image }),
            });
        } catch (err) {
            console.warn('sendScanFrame failed:', err.message);
            connectedRef.current = false;
        }
    }, []);

    const isConnected = useCallback(() => {
        return !!(connectedRef.current && clientRef.current?.connected);
    }, []);

    return { sendFrame, sendScanFrame, isConnected };
}