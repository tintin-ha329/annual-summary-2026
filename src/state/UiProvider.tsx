import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Modal } from '../components/Modal';
import { PrivacyDialog } from '../components/PrivacyDialog';

export type ToastTone = 'info' | 'success' | 'error';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ConfirmState {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

interface UiContextValue {
  toast: (message: string, tone?: ToastTone) => void;
  openPrivacy: () => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const UiContext = createContext<UiContextValue | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const confirmRef = useRef<ConfirmState | null>(null);
  const toastIdRef = useRef(0);

  const toast = useCallback((message: string, tone: ToastTone = 'info') => {
    toastIdRef.current += 1;
    const id = toastIdRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const openPrivacy = useCallback(() => setPrivacyOpen(true), []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      const previous = confirmRef.current;
      if (previous) {
        previous.resolve(false);
      }
      const next = { options, resolve };
      confirmRef.current = next;
      setConfirmState(next);
    });
  }, []);

  const settleConfirm = useCallback((value: boolean) => {
    const current = confirmRef.current;
    confirmRef.current = null;
    setConfirmState(null);
    current?.resolve(value);
  }, []);

  const value = useMemo<UiContextValue>(
    () => ({ toast, openPrivacy, confirm }),
    [toast, openPrivacy, confirm],
  );

  const options = confirmState?.options;

  return (
    <UiContext.Provider value={value}>
      {children}
      <PrivacyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
      <Modal
        open={confirmState !== null}
        onClose={() => settleConfirm(false)}
        title={options?.title ?? '请确认'}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => settleConfirm(false)}>
              {options?.cancelLabel ?? '取消'}
            </button>
            <button
              type="button"
              className={`btn ${options?.danger ? 'btn-danger-solid' : 'btn-primary'}`}
              onClick={() => settleConfirm(true)}
            >
              {options?.confirmLabel ?? '继续'}
            </button>
          </>
        }
      >
        {options?.message ? <div className="confirm-message">{options.message}</div> : null}
      </Modal>
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={`toast toast--${item.tone}`}>
            {item.message}
          </div>
        ))}
      </div>
    </UiContext.Provider>
  );
}

export function useUi(): UiContextValue {
  const context = useContext(UiContext);
  if (!context) throw new Error('useUi must be used inside UiProvider');
  return context;
}
