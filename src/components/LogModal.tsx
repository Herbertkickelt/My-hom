import React from 'react';
import { soundManager } from '../sound';
import { BookOpen, X } from 'lucide-react';

interface LogModalProps {
  logs: string[];
  onClose: () => void;
}

export const LogModal: React.FC<LogModalProps> = ({ logs, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="ew-frame rounded-2xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 ew-bar border-b flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#e4be6d]" />
            <h2 className="font-display text-lg font-bold ew-gold-text">Chronik</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              onClose();
            }}
            className="w-10 h-10 rounded-lg ew-btn flex items-center justify-center"
            aria-label="Schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto ew-scroll p-6 space-y-2 text-xs">
          {logs.map((entry, idx) => (
            <div
              key={idx}
              className="py-2 px-3 rounded-lg bg-[#0d141e]/85 border border-white/5 text-[#d4cdbe]"
            >
              {entry}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
