import React from 'react';
import { X } from 'lucide-react';

function Modal({ isOpen, onClose, children }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-primary-light border border-white/10 rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto backdrop-blur-sm">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/10 sticky top-0 bg-primary-light">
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
      </div>
    </div>
  );
}

export default Modal;
