import React from 'react';
import { ResourceType, Resources } from '../types';
import { RESOURCE_META } from '../gameData';
import { ResourceIcon } from './Icons';
import { soundManager } from '../sound';
import { Save, Volume2, VolumeX } from 'lucide-react';

interface TopBarProps {
  resources: Resources;
  day: number;
  week: number;
  isEnemyTurn: boolean;
  onOpenSave: () => void;
}

const RESOURCE_ORDER: ResourceType[] = ['gold', 'wood', 'ore', 'crystal', 'gems', 'aether'];

export const TopBar: React.FC<TopBarProps> = ({
  resources,
  day,
  week,
  isEnemyTurn,
  onOpenSave,
}) => {
  const [soundOn, setSoundOn] = React.useState(soundManager.enabled);

  const toggleSound = () => {
    const next = !soundOn;
    soundManager.enabled = next;
    setSoundOn(next);
    if (next) soundManager.playClick();
  };

  return (
    <header className="relative z-40 ew-bar border-b px-3 sm:px-5 h-12 flex items-center justify-between gap-4 select-none shrink-0">
      {/* Zone 1: Clean unboxed 6-resource bar */}
      <div className="flex items-center gap-3 sm:gap-5 overflow-x-auto no-scrollbar min-w-0">
        {RESOURCE_ORDER.map(res => (
          <div
            key={res}
            className="flex items-center gap-1.5 shrink-0"
            title={RESOURCE_META[res].label}
          >
            <ResourceIcon type={res} className="w-4 h-4 shrink-0" />
            <span className="text-xs font-semibold tabular-nums text-[#ede4ce]">
              {resources[res].toLocaleString('de-DE')}
            </span>
          </div>
        ))}
      </div>

      {/* Zone 2: Clean typographic day/week separator (zero pills) */}
      <div className="hidden md:flex items-center gap-2 text-xs text-[#b8c1cf] whitespace-nowrap shrink-0 tabular-nums">
        <span className="font-display text-[#edd6a1] tracking-wide">
          {isEnemyTurn ? 'Aschenpakt zieht' : `Tag ${day}`}
        </span>
        <span aria-hidden="true">·</span>
        <span>Woche {week}</span>
      </div>

      {/* Zone 3: Minimal utility actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundManager.playClick();
            onOpenSave();
          }}
          className="w-9 h-9 rounded-md ew-btn flex items-center justify-center"
          aria-label="Speichern und Laden"
          title="Speichern / Laden"
        >
          <Save className="w-4 h-4 text-[#dfc17e]" />
        </button>
        <button
          type="button"
          onClick={toggleSound}
          className="w-9 h-9 rounded-md ew-btn flex items-center justify-center"
          aria-label={soundOn ? 'Ton ausschalten' : 'Ton einschalten'}
          title={soundOn ? 'Ton aus' : 'Ton an'}
        >
          {soundOn ? (
            <Volume2 className="w-4 h-4 text-[#6cd8e6]" />
          ) : (
            <VolumeX className="w-4 h-4 text-[#d97b68]" />
          )}
        </button>
      </div>
    </header>
  );
};
