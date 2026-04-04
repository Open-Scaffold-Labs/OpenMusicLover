import React from 'react';
import { X } from 'lucide-react';

function Modal({ isOpen, onClose, children, hideBottomClose }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="bg-primary-light border border-white/10 rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto backdrop-blur-sm">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/10 sticky top-0 bg-primary-light z-10 rounded-t-lg">
          <button
            onClick={onClose}
            className="p-1 hover:bg-white/10 rounded transition-colors ml-auto"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {children}
        </div>

        {/* Bottom close — always reachable at the end of scroll */}
        {!hideBottomClose && (
          <div className="px-6 pb-6 pt-2 border-t border-white/10">
            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-lg font-medium text-gray-300 text-sm bg-white/10 hover:bg-white/20 transition-all"
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default Modal;
