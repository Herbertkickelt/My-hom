import React from 'react';
import { Hero } from '../types';
import { ARTIFACTS, CREATURES, SPELLS } from '../gameData';
import { CreatureEmblem, FactionCrest, WarMachineBadge } from './Icons';
import { soundManager } from '../sound';
import { X } from 'lucide-react';

interface HeroModalProps {
  hero: Hero;
  onClose: () => void;
}

export const HeroModal: React.FC<HeroModalProps> = ({ hero, onClose }) => {
  const totalAlign = Math.max(1, hero.tears + hero.blood);
  const tearsPct = Math.round((hero.tears / totalAlign) * 100);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="ew-frame rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 ew-bar border-b flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <FactionCrest faction={hero.factionId} className="w-7 h-7 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold ew-gold-text truncate">{hero.name}</h2>
              <div className="text-xs text-[#aeb8c7] truncate">
                {hero.title} · Stufe {hero.level} · {hero.className}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              onClose();
            }}
            className="w-10 h-10 rounded-lg ew-btn flex items-center justify-center shrink-0"
            aria-label="Heldenansicht schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto ew-scroll p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Portrait & Alignment */}
          <div className="md:col-span-4 space-y-4">
            <div className="rounded-xl overflow-hidden border border-[#c49e56]/45 aspect-square bg-[#0b1018]">
              <img
                src={hero.portrait}
                alt={hero.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <p className="text-xs leading-relaxed text-[#bdb7a8]">{hero.biography}</p>

            {/* Tears / Blood Reputation (HoMM6 signature!) */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="flex justify-between text-[11px] tabular-nums">
                <span className="text-[#69dbe8]">Tränen {hero.tears}</span>
                <span className="text-[#eb7960]">Blut {hero.blood}</span>
              </div>
              <div className="h-2 rounded-full bg-[#361614] overflow-hidden border border-white/10">
                <div
                  className="h-full bg-gradient-to-r from-[#2ba8b8] to-[#7debf2]"
                  style={{ width: `${tearsPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Stats, Skills, Artifacts, Army */}
          <div className="md:col-span-8 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Angriff', val: hero.attack },
                { label: 'Verteidigung', val: hero.defense },
                { label: 'Zauberkunst', val: hero.magic },
                { label: 'Wissen', val: hero.knowledge },
              ].map(s => (
                <div key={s.label} className="rounded-lg bg-[#0d141f] border border-[#c49e56]/25 p-3">
                  <div className="text-[11px] text-[#9aa5b5]">{s.label}</div>
                  <div className="font-display text-xl font-bold text-[#f3e4be] tabular-nums mt-0.5">
                    {s.val}
                  </div>
                </div>
              ))}
            </div>

            {/* XP & Movement */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <div className="flex justify-between tabular-nums">
                  <span className="text-[#a5b0c0]">Erfahrung</span>
                  <span className="text-[#eed082]">{hero.exp} / {hero.maxExp} EP</span>
                </div>
                <div className="h-2 rounded bg-[#0c121a] border border-white/10 overflow-hidden">
                  <div className="h-full bg-[#cfa046]" style={{ width: `${Math.min(100, (hero.exp / hero.maxExp) * 100)}%` }} />
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between tabular-nums">
                  <span className="text-[#a5b0c0]">Bewegung & Mana</span>
                  <span className="text-[#77e0ed]">{hero.movementPoints.toFixed(1)} BP · {hero.mana}/{hero.maxMana} MP</span>
                </div>
                <div className="h-2 rounded bg-[#0c121a] border border-white/10 overflow-hidden">
                  <div className="h-full bg-[#38b8c9]" style={{ width: `${Math.min(100, (hero.mana / hero.maxMana) * 100)}%` }} />
                </div>
              </div>
            </div>

            {/* Artifacts & War Machines */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h3 className="font-display text-xs font-semibold text-[#e6c982]">Artefakte</h3>
                <div className="space-y-1.5">
                  {hero.artifacts.length === 0 ? (
                    <div className="text-xs text-[#8f9aad]">Keine Artefakte angelegt.</div>
                  ) : (
                    hero.artifacts.map(id => {
                      const art = ARTIFACTS[id];
                      if (!art) return null;
                      return (
                        <div key={id} className="p-2 rounded-lg bg-[#0d141e] border border-white/10 text-xs">
                          <div className="font-semibold text-[#f1e5c8]">{art.name}</div>
                          <div className="text-[11px] text-[#9faab8]">{art.description}</div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-xs font-semibold text-[#e6c982]">Zauber & Kriegsgerät</h3>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#8ee3ee]">
                  {hero.spells.map(sp => (
                    <span key={sp}>{SPELLS[sp]?.name ?? sp}</span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-3 pt-1.5 border-t border-white/10">
                  {hero.warMachines.map(wm => (
                    <WarMachineBadge key={wm} id={wm} />
                  ))}
                </div>
              </div>
            </div>

            {/* Army */}
            <div className="space-y-2">
              <h3 className="font-display text-xs font-semibold text-[#e6c982]">Armee</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {hero.army.map(st => {
                  const c = CREATURES[st.creatureId];
                  return (
                    <div key={st.creatureId} className="p-2.5 rounded-lg bg-[#0d141e] border border-[#c49e56]/25 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CreatureEmblem creatureId={c.id} factionId={c.factionId} className="w-9 h-9 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#f3e9d2] truncate">{c.name}</div>
                          <div className="text-[11px] text-[#9da8b8] tabular-nums">
                            Stufe {c.tier} · LP {c.hp} · SCH {c.damageMin}-{c.damageMax}
                          </div>
                        </div>
                      </div>
                      <span className="font-display text-sm font-bold text-[#f0cf80] tabular-nums">
                        {st.count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
