import React, { useState, useEffect, useCallback, createContext, useContext } from 'react';
import { X, AlertCircle, CheckCircle, Info } from 'lucide-react';

const ToastContext = createContext(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

function ToastItem({ toast, onDismiss }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), toast.duration || 5000);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  const icons = {
    error: <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />,
    success: <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0" />,
    info: <Info className="w-5 h-5 text-blue-400 flex-shrink-0" />,
  };

  const borderColors = {
    error: 'border-rose-500/40',
    success: 'border-emerald-500/40',
    info: 'border-blue-500/40',
  };

  return (
    <div className={`flex items-start gap-3 p-3 bg-primary-light border ${borderColors[toast.type] || borderColors.info} rounded-lg shadow-lg max-w-sm animate-slide-in`}>
      {icons[toast.type] || icons.info}
      <p className="text-sm text-gray-200 flex-1">{toast.message}</p>
      <button onClick={() => onDismiss(toast.id)} className="text-gray-500 hover:text-gray-300">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

let toastId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'info', duration = 5000) => {
    const id = ++toastId;
    setToasts(prev => [...prev.slice(-4), { id, message, type, duration }]);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const toast = {
    error: (msg) => addToast(msg, 'error', 6000),
    success: (msg) => addToast(msg, 'success', 4000),
    info: (msg) => addToast(msg, 'info', 5000),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map(t => (
          <ToastItem key={t.id} toast={t} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
