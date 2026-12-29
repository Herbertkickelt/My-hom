import React, { useState } from 'react';
import { Hero, ResourceType, Resources, Town } from '../types';
import { ASSETS, CREATURES, RESOURCE_META, TOWN_BUILDINGS } from '../gameData';
import { CreatureEmblem, FactionCrest, ResourceIcon } from './Icons';
import { soundManager } from '../sound';
import { ArrowLeftRight, Building2, Check, Lock, Shield, Users, X } from 'lucide-react';

interface TownScreenProps {
  town: Town;
  resources: Resources;
  hero?: Hero;
  onBuild: (townId: string, buildingId: string) => void;
  onRecruit: (townId: string, creatureId: string, count: number) => void;
  onTrade: (give: ResourceType, giveAmount: number, get: ResourceType, getAmount: number) => void;
  onTransferToHero: (townId: string, creatureId: string, count: number) => void;
  onTransferToGarrison: (townId: string, creatureId: string, count: number) => void;
  onClose: () => void;
}

export const TownScreen: React.FC<TownScreenProps> = ({
  town,
  resources,
  hero,
  onBuild,
  onRecruit,
  onTrade,
  onTransferToHero,
  onTransferToGarrison,
  onClose,
}) => {
  const [tab, setTab] = useState<'buildings' | 'recruit' | 'market' | 'garrison'>('buildings');
  const [recruitQty, setRecruitQty] = useState<Record<string, number>>({});

  const defs = TOWN_BUILDINGS[town.factionId === 'aschenpakt' ? 'aschenpakt' : 'wellenreich'];
  const bgImg = town.factionId === 'aschenpakt' ? ASSETS.aschenpaktBg : ASSETS.perlennestBg;
  const hasMarket = town.buildings.includes('wellenreich_market') || town.factionId === 'aschenpakt';

  const canAfford = (cost: Partial<Resources>) =>
    (Object.entries(cost) as Array<[ResourceType, number]>).every(
      ([res, amt]) => resources[res] >= (amt ?? 0)
    );

  const dailyGold = defs
    .filter(b => town.buildings.includes(b.id) && b.goldBonus)
    .reduce((acc, b) => acc + (b.goldBonus ?? 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#06090e] overflow-hidden">
      {/* Full-bleed dark-fantasy oil-painting panorama */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src={bgImg}
          alt={town.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#06090e] via-[#06090e]/75 to-[#06090e]/55" />
      </div>

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-4 sm:px-6 py-3 ew-bar border-b">
        <div className="flex items-center gap-3 min-w-0">
          <FactionCrest faction={town.factionId} className="w-8 h-8 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-bold ew-gold-text truncate">
              {town.name}
            </h2>
            <div className="flex items-center gap-2 text-xs text-[#b7c0ce] tabular-nums">
              <span>{town.factionId === 'wellenreich' ? 'Wellenreich' : 'Aschenpakt'}</span>
              <span aria-hidden="true">·</span>
              <span>+{dailyGold.toLocaleString('de-DE')} Gold/Tag</span>
              <span aria-hidden="true">·</span>
              <span>{town.builtToday ? 'Heute bereits gebaut' : '1 Bauplatz frei'}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            soundManager.playClick();
            onClose();
          }}
          className="w-11 h-11 rounded-lg ew-btn flex items-center justify-center shrink-0"
          aria-label="Stadtansicht schließen"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      {/* Tabs */}
      <div className="relative z-10 flex items-center gap-1.5 px-4 sm:px-6 py-2.5 border-b border-[#c49e56]/20 bg-[#0b1018]/75 overflow-x-auto">
        {(
          [
            { id: 'buildings', label: 'Bauwerke', icon: Building2 },
            { id: 'recruit', label: 'Rekrutierung', icon: Users },
            { id: 'market', label: 'Hafenmarkt', icon: ArrowLeftRight },
            { id: 'garrison', label: 'Garnison', icon: Shield },
          ] as const
        ).map(item => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                soundManager.playClick();
                setTab(item.id);
              }}
              className={`px-4 min-h-[42px] rounded-md text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'ew-btn-primary'
                  : 'text-[#bfb7a4] hover:text-[#f2e8cf] hover:bg-white/5 border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 overflow-y-auto ew-scroll p-4 sm:p-6">
        <div className="max-w-6xl mx-auto">
          {tab === 'buildings' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {defs.map(b => {
                const isBuilt = town.buildings.includes(b.id);
                const missingPrereqs = b.prereqs.filter(p => !town.buildings.includes(p));
                const affordable = canAfford(b.cost);
                const canBuild = !isBuilt && missingPrereqs.length === 0 && affordable && !town.builtToday;
                const creature = b.creatureId ? CREATURES[b.creatureId] : null;

                return (
                  <div
                    key={b.id}
                    className={`rounded-xl p-4 flex flex-col justify-between gap-4 border backdrop-blur-md transition-colors ${
                      isBuilt
                        ? 'bg-[#11242b]/80 border-[#4dc9b8]/45'
                        : 'bg-[#0e141e]/88 border-[#c49e56]/28'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {creature ? (
                            <CreatureEmblem creatureId={creature.id} factionId={creature.factionId} className="w-10 h-10 shrink-0" />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-[#1a2230] border border-[#c49e56]/40 flex items-center justify-center shrink-0">
                              <Building2 className="w-5 h-5 text-[#e3be70]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <h3 className="font-display text-sm font-bold text-[#f3e5c2] truncate">
                              {b.name}
                            </h3>
                            <span className="text-[11px] text-[#9fa9b8]">
                              {creature ? `Behausung Stufe ${creature.tier}` : b.category === 'core' ? 'Zitadelle' : b.category === 'magic' ? 'Magie' : 'Wirtschaft'}
                            </span>
                          </div>
                        </div>

                        {isBuilt ? (
                          <Check className="w-4 h-4 text-[#5ce0bd] shrink-0 mt-1" />
                        ) : missingPrereqs.length > 0 ? (
                          <Lock className="w-4 h-4 text-[#7c8799] shrink-0 mt-1" />
                        ) : null}
                      </div>

                      <p className="text-xs leading-relaxed text-[#c6c0b2]">{b.description}</p>

                      {missingPrereqs.length > 0 && (
                        <div className="text-[11px] text-[#d99d6a]">
                          Benötigt: {missingPrereqs.map(p => defs.find(d => d.id === p)?.name ?? p).join(', ')}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/10">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
                        {(Object.entries(b.cost) as Array<[ResourceType, number]>).map(([res, amt]) => (
                          <span
                            key={res}
                            className={`inline-flex items-center gap-1 ${
                              resources[res] >= amt ? 'text-[#e8dec6]' : 'text-[#e07060]'
                            }`}
                          >
                            <ResourceIcon type={res} className="w-3.5 h-3.5" />
                            {amt}
                          </span>
                        ))}
                        {Object.keys(b.cost).length === 0 && (
                          <span className="text-[#8e99aa]">Startgebäude</span>
                        )}
                      </div>

                      {isBuilt ? (
                        <span className="text-xs font-semibold text-[#5ce0bd]">Errichtet</span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canBuild}
                          onClick={() => {
                            soundManager.playBuild();
                            onBuild(town.id, b.id);
                          }}
                          className="px-4 min-h-[38px] rounded-md text-xs font-semibold ew-btn-primary whitespace-nowrap shrink-0"
                        >
                          {town.builtToday ? 'Limit erreicht' : 'Bauen'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'recruit' && (
            <div className="space-y-4">
              {!hero && (
                <div className="p-3 rounded-lg bg-[#2a1c14]/80 border border-[#d49650]/40 text-xs text-[#f0d2a8]">
                  Kein Held in der Nähe — rekrutierte Truppen werden direkt in der Stadtgarnison stationiert.
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {defs
                  .filter(b => b.creatureId)
                  .map(b => {
                    const c = CREATURES[b.creatureId!];
                    const built = town.buildings.includes(b.id);
                    const avail = town.availableRecruits[c.id] ?? 0;

                    // Compute max affordable count across all cost resources
                    let maxAff = avail;
                    for (const [res, amt] of Object.entries(c.cost) as Array<[ResourceType, number]>) {
                      if (amt > 0) {
                        maxAff = Math.min(maxAff, Math.floor(resources[res] / amt));
                      }
                    }

                    const qty = Math.min(Math.max(1, recruitQty[c.id] ?? Math.min(avail, maxAff)), Math.max(1, avail));
                    const totalCost: Partial<Resources> = {};
                    for (const [res, amt] of Object.entries(c.cost) as Array<[ResourceType, number]>) {
                      totalCost[res] = amt * qty;
                    }
                    const affordable = built && avail > 0 && qty <= maxAff;

                    return (
                      <div
                        key={c.id}
                        className={`rounded-xl p-4 border backdrop-blur-md flex flex-col gap-3 ${
                          built
                            ? 'bg-[#0e1520]/90 border-[#c49e56]/35'
                            : 'bg-[#0b0f16]/75 border-white/10 opacity-65'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <CreatureEmblem creatureId={c.id} factionId={c.factionId} className="w-12 h-12 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-baseline justify-between gap-2">
                              <h3 className="font-display text-sm font-bold text-[#f3e5c2] truncate">
                                {c.name}
                              </h3>
                              <span className="text-xs text-[#9fa9b8] tabular-nums whitespace-nowrap">
                                Verfügbar: <strong className="text-[#f2d68d]">{avail}</strong>
                              </span>
                            </div>
                            <div className="text-[11px] text-[#a7b2c2] mt-0.5 tabular-nums">
                              ANG {c.attack} · VER {c.defense} · SCH {c.damageMin}-{c.damageMax} · LP {c.hp} · INI {c.initiative}
                              {c.shots > 0 ? ' · Fernkampf' : ''}
                              {c.traits.includes('flying') ? ' · Fliegend' : ''}
                              {c.traits.includes('no_retaliation') ? ' · Keine Vergeltung' : ''}
                            </div>
                            <p className="text-xs text-[#b5afa2] mt-1">{c.description}</p>
                          </div>
                        </div>

                        {built ? (
                          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 flex-1 min-w-[160px]">
                              <input
                                type="range"
                                min={1}
                                max={Math.max(1, avail)}
                                value={qty}
                                disabled={avail === 0}
                                onChange={e =>
                                  setRecruitQty(prev => ({ ...prev, [c.id]: Number(e.target.value) }))
                                }
                                className="flex-1 accent-[#c99b44]"
                              />
                              <span className="text-xs font-semibold tabular-nums text-[#f2e2b8] w-8 text-right">
                                {avail > 0 ? qty : 0}
                              </span>
                              <button
                                type="button"
                                disabled={maxAff === 0}
                                onClick={() => setRecruitQty(prev => ({ ...prev, [c.id]: maxAff }))}
                                className="px-2.5 py-1 text-[11px] rounded ew-btn"
                              >
                                Max
                              </button>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-2 text-xs tabular-nums">
                                {(Object.entries(totalCost) as Array<[ResourceType, number]>).map(([res, amt]) => (
                                  <span key={res} className="inline-flex items-center gap-1 text-[#eadcb8]">
                                    <ResourceIcon type={res} className="w-3.5 h-3.5" />
                                    {amt}
                                  </span>
                                ))}
                              </div>
                              <button
                                type="button"
                                disabled={!affordable}
                                onClick={() => {
                                  soundManager.playCoin();
                                  onRecruit(town.id, c.id, qty);
                                  setRecruitQty(prev => ({ ...prev, [c.id]: 1 }));
                                }}
                                className="px-4 min-h-[40px] rounded-md text-xs font-semibold ew-btn-primary whitespace-nowrap"
                              >
                                Anwerben
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="pt-2 border-t border-white/10 text-xs text-[#9fa9b8]">
                            Errichte zuerst <strong className="text-[#e8d5a8]">{b.name}</strong>.
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {tab === 'market' && (
            <div className="space-y-4">
              {!hasMarket ? (
                <div className="p-6 rounded-xl ew-frame text-center text-sm text-[#c6c0b2]">
                  Errichte zuerst den <strong className="text-[#f0d89a]">Hafenmarkt</strong>, um Rohstoffe gegen Gold zu handeln.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(['wood', 'ore', 'crystal', 'gems', 'aether'] as ResourceType[]).map(res => {
                    const meta = RESOURCE_META[res];
                    return (
                      <div key={res} className="rounded-xl p-4 ew-frame flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <ResourceIcon type={res} className="w-6 h-6" />
                            <div>
                              <h3 className="font-display text-sm font-bold text-[#f3e5c2]">{meta.label}</h3>
                              <div className="text-[11px] text-[#9fa9b8] tabular-nums">
                                Bestand: {resources[res]}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
                          <button
                            type="button"
                            disabled={resources.gold < meta.marketBuyGold}
                            onClick={() => {
                              soundManager.playCoin();
                              onTrade('gold', meta.marketBuyGold, res, 1);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-md ew-btn text-xs flex items-center justify-between"
                          >
                            <span>1 {meta.label} kaufen</span>
                            <span className="inline-flex items-center gap-1 tabular-nums text-[#f2d07e]">
                              {meta.marketBuyGold} <ResourceIcon type="gold" className="w-3.5 h-3.5" />
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={resources[res] < 1}
                            onClick={() => {
                              soundManager.playCoin();
                              onTrade(res, 1, 'gold', meta.marketSellGold);
                            }}
                            className="w-full min-h-[42px] px-3 rounded-md ew-btn text-xs flex items-center justify-between"
                          >
                            <span>1 {meta.label} verkaufen</span>
                            <span className="inline-flex items-center gap-1 tabular-nums text-[#5ce0bd]">
                              +{meta.marketSellGold} <ResourceIcon type="gold" className="w-3.5 h-3.5" />
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'garrison' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl p-4 ew-frame space-y-3">
                <h3 className="font-display text-sm font-bold text-[#f3e5c2]">Stadtgarnison</h3>
                {town.garrison.length === 0 ? (
                  <p className="text-xs text-[#95a0b0]">Keine Truppen in der Garnison.</p>
                ) : (
                  <div className="space-y-2">
                    {town.garrison.map(st => {
                      const c = CREATURES[st.creatureId];
                      return (
                        <div key={st.creatureId} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#0c121b]/80 border border-white/10">
                          <div className="flex items-center gap-3 min-w-0">
                            <CreatureEmblem creatureId={c.id} factionId={c.factionId} className="w-9 h-9 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#f2e8cf] truncate">{c.name}</div>
                              <div className="text-[11px] text-[#a5b0c0] tabular-nums">Anzahl: {st.count}</div>
                            </div>
                          </div>
                          {hero && (
                            <button
                              type="button"
                              onClick={() => {
                                soundManager.playClick();
                                onTransferToHero(town.id, st.creatureId, st.count);
                              }}
                              className="px-3 min-h-[36px] rounded ew-btn text-xs whitespace-nowrap"
                            >
                              Zu {hero.name.split(' ')[0]}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl p-4 ew-frame space-y-3">
                <h3 className="font-display text-sm font-bold text-[#f3e5c2]">
                  {hero ? `Armee: ${hero.name}` : 'Kein Held ausgewählt'}
                </h3>
                {!hero ? (
                  <p className="text-xs text-[#95a0b0]">Wähle zuerst einen Helden auf der Weltkarte.</p>
                ) : hero.army.length === 0 ? (
                  <p className="text-xs text-[#95a0b0]">Keine Truppen in der Heldenarmee.</p>
                ) : (
                  <div className="space-y-2">
                    {hero.army.map(st => {
                      const c = CREATURES[st.creatureId];
                      const canLeave = hero.army.length > 1;
                      return (
                        <div key={st.creatureId} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#0c121b]/80 border border-white/10">
                          <div className="flex items-center gap-3 min-w-0">
                            <CreatureEmblem creatureId={c.id} factionId={c.factionId} className="w-9 h-9 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#f2e8cf] truncate">{c.name}</div>
                              <div className="text-[11px] text-[#a5b0c0] tabular-nums">Anzahl: {st.count}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!canLeave}
                            onClick={() => {
                              soundManager.playClick();
                              onTransferToGarrison(town.id, st.creatureId, st.count);
                            }}
                            className="px-3 min-h-[36px] rounded ew-btn text-xs whitespace-nowrap"
                          >
                            In Garnison
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
