import React from 'react';
import { Quest, ResourceType } from '../types';
import { ResourceIcon } from './Icons';
import { soundManager } from '../sound';
import { CheckCircle2, ScrollText, X } from 'lucide-react';

interface QuestLogModalProps {
  quests: Quest[];
  onClose: () => void;
}

export const QuestLogModal: React.FC<QuestLogModalProps> = ({ quests, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="ew-frame rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 ew-bar border-b flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ScrollText className="w-5 h-5 text-[#e4be6d]" />
            <h2 className="font-display text-lg font-bold ew-gold-text">Aufträge</h2>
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

        <div className="flex-1 overflow-y-auto ew-scroll p-6 space-y-3">
          {quests.map(q => (
            <div
              key={q.id}
              className="p-4 rounded-xl bg-[#0d141f] border border-[#c49e56]/25 flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] text-[#9aa6b8]">
                    {q.kind === 'main' ? 'Hauptauftrag' : 'Nebenauftrag'}
                    {q.completed ? ' · Abgeschlossen' : ''}
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#f4e4bd] mt-0.5">{q.title}</h3>
                </div>
                {q.completed && <CheckCircle2 className="w-5 h-5 text-[#5ce0bd] shrink-0" />}
              </div>
              <p className="text-xs leading-relaxed text-[#c2bcad]">{q.description}</p>
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10 text-xs tabular-nums">
                <span className="text-[#95a0b2]">Belohnung:</span>
                {(Object.entries(q.reward) as Array<[ResourceType, number]>).map(([res, amt]) => (
                  <span key={res} className="inline-flex items-center gap-1 text-[#eadbb6]">
                    <ResourceIcon type={res} className="w-3.5 h-3.5" />
                    {amt}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
