import { createContext, useContext, useState, useCallback, useRef } from 'react';
import { IconAlertCircle, IconHelpCircle } from './ActionIcons';
import './ConfirmDialog.css';

const ConfirmContext = createContext(null);

export function ConfirmDialogProvider({ children }) {
    const [dialog, setDialog] = useState(null);
    const resolver = useRef(null);

    // confirm({ title, message, confirmText, cancelText, variant: 'default' | 'danger', hideCancel: boolean })
    const confirm = useCallback((options = {}) => {
        return new Promise((resolve) => {
            resolver.current = resolve;
            setDialog({
                title: options.title ?? 'Xác nhận',
                message: options.message ?? 'Bạn có chắc chắn muốn thực hiện thao tác này?',
                confirmText: options.confirmText ?? 'Xác nhận',
                cancelText: options.cancelText ?? 'Hủy',
                variant: options.variant ?? 'default',
                hideCancel: options.hideCancel ?? false,
            });
        });
    }, []);

    const handleClose = (result) => {
        setDialog(null);
        if (resolver.current) {
            resolver.current(result);
            resolver.current = null;
        }
    };

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            {dialog && (
                <div
                    className="cf-overlay"
                    onClick={() => { if (!dialog.hideCancel) handleClose(false); }}
                >
                    <div className="cf-box" onClick={(e) => e.stopPropagation()}>
                        <div className={`cf-icon cf-icon--${dialog.variant}`}>
                            {dialog.variant === 'danger' ? <IconAlertCircle width="22" height="22" /> : <IconHelpCircle width="22" height="22" />}
                        </div>
                        <h3 className="cf-title">{dialog.title}</h3>
                        <p className="cf-message">{dialog.message}</p>
                        <div className="cf-actions">
                            {!dialog.hideCancel && (
                                <button className="cf-btn cf-btn--cancel" onClick={() => handleClose(false)}>
                                    {dialog.cancelText}
                                </button>
                            )}
                            <button
                                className={`cf-btn cf-btn--confirm cf-btn--${dialog.variant}`}
                                onClick={() => handleClose(true)}
                                autoFocus
                            >
                                {dialog.confirmText}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </ConfirmContext.Provider>
    );
}

export function useConfirm() {
    const ctx = useContext(ConfirmContext);
    if (!ctx) throw new Error('useConfirm phải được dùng bên trong <ConfirmDialogProvider>');
    return ctx;
}