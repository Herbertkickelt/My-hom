import React from 'react';
import { ResourceType, FactionId, WarMachineId } from '../types';

export const ResourceIcon: React.FC<{ type: ResourceType; className?: string }> = ({ type, className = 'w-4 h-4' }) => {
  switch (type) {
    case 'gold':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="#c99335" stroke="#fae2a0" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="6" fill="none" stroke="#805618" strokeWidth="1" />
          <path d="M12 7.5L13.6 11L17 12L13.6 13L12 16.5L10.4 13L7 12L10.4 11Z" fill="#fff2c4" />
        </svg>
      );
    case 'wood':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M4 15L14 6L20 10L10 19Z" fill="#8b5a2b" stroke="#d4a36a" strokeWidth="1.2" />
          <ellipse cx="7" cy="17" rx="3" ry="2.2" transform="rotate(-35 7 17)" fill="#c99a62" stroke="#5b3818" strokeWidth="1" />
          <path d="M7 10L16 14" stroke="#5b3818" strokeWidth="1" opacity="0.7" />
        </svg>
      );
    case 'ore':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon points="4,16 8,7 15,5 20,12 17,19 8,19" fill="#6b7a8c" stroke="#c8d4e3" strokeWidth="1.3" />
          <polygon points="8,7 15,5 12,13 7,12" fill="#9fb0c4" />
          <polygon points="12,13 20,12 17,19" fill="#465261" />
        </svg>
      );
    case 'crystal':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon points="12,2.5 18,9.5 15,21.5 9,21.5 6,9.5" fill="#7f4db8" stroke="#e4c2ff" strokeWidth="1.2" />
          <polygon points="12,2.5 18,9.5 12,13" fill="#b480f0" />
          <polygon points="12,13 18,9.5 15,21.5" fill="#5d3291" />
        </svg>
      );
    case 'gems':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon points="7,5 17,5 21,10 12,21 3,10" fill="#1e8a70" stroke="#9cf5db" strokeWidth="1.2" />
          <polygon points="7,5 17,5 12,11" fill="#5ce0bd" />
          <polygon points="12,11 21,10 12,21" fill="#146350" />
        </svg>
      );
    case 'aether':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="5" fill="#46c2e8" stroke="#d9f8ff" strokeWidth="1.3" />
          <ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-28 12 12)" fill="none" stroke="#8ae6ff" strokeWidth="1.4" />
          <ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(32 12 12)" fill="none" stroke="#5ec9eb" strokeWidth="1.1" opacity="0.7" />
        </svg>
      );
  }
};

export const FactionCrest: React.FC<{ faction: FactionId; className?: string }> = ({ faction, className = 'w-6 h-6' }) => {
  if (faction === 'wellenreich') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path d="M12 2L20 6V12C20 17 16.5 20.5 12 22C7.5 20.5 4 17 4 12V6L12 2Z" fill="#123a4a" stroke="#d6b46c" strokeWidth="1.5" />
        <path d="M12 5.5V17M9.2 8.2L12 5.5L14.8 8.2M8 10.5C9.5 13 14.5 13 16 10.5" fill="none" stroke="#7ce6ee" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (faction === 'aschenpakt') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path d="M12 2L20 6V12C20 17 16.5 20.5 12 22C7.5 20.5 4 17 4 12V6L12 2Z" fill="#3b1212" stroke="#d97b3b" strokeWidth="1.5" />
        <path d="M12 6C13.8 9 16 10.5 16 13.5C16 16 14.2 17.5 12 17.5C9.8 17.5 8 16 8 13.5C8 10.5 10.2 9 12 6Z" fill="#f06f32" />
        <path d="M12 10.5C13 12 13.8 12.8 13.8 14.4C13.8 15.6 13 16.3 12 16.3C11 16.3 10.2 15.6 10.2 14.4C10.2 12.8 11 12 12 10.5Z" fill="#ffd27a" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2L20 6V12C20 17 16.5 20.5 12 22C7.5 20.5 4 17 4 12V6L12 2Z" fill="#2b313c" stroke="#9fa7b3" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="3" fill="#c9bfa8" />
    </svg>
  );
};

export const CreatureEmblem: React.FC<{ creatureId: string; factionId: FactionId; className?: string }> = ({
  creatureId,
  factionId,
  className = 'w-10 h-10',
}) => {
  const isWave = factionId === 'wellenreich';
  const bg = isWave ? '#0e2d3b' : '#321312';
  const stroke = isWave ? '#79dce3' : '#eb7d44';
  const accent = isWave ? '#f0d897' : '#ffbf5e';

  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill={bg} stroke={stroke} strokeWidth="2" />
      {creatureId === 'tide_impling' && (
        <path d="M20 9C25 16 28 20 28 24.5C28 29 24.5 32 20 32C15.5 32 12 29 12 24.5C12 20 15 16 20 9Z" fill="#46bfd1" stroke={accent} strokeWidth="1.2" />
      )}
      {creatureId === 'tide_skimmer' && (
        <g stroke={accent} strokeWidth="1.8" strokeLinecap="round" fill="none">
          <path d="M11 26C16 20 24 20 29 26" stroke="#5bd5e6" />
          <path d="M13 28L27 12M22 12H27V17" />
        </g>
      )}
      {creatureId === 'tide_caller' && (
        <g fill="none" strokeLinecap="round">
          <path d="M9 21C14 14 18 14 20 18C22 14 26 14 31 21" stroke="#7feaf2" strokeWidth="2" />
          <path d="M20 10V29M16 14L20 9L24 14" stroke={accent} strokeWidth="1.8" />
        </g>
      )}
      {creatureId === 'tide_guardian' && (
        <path d="M20 8L30 13V21C30 27 25.5 31 20 33C14.5 31 10 27 10 21V13L20 8Z" fill="#286d80" stroke={accent} strokeWidth="1.8" />
      )}
      {creatureId === 'tide_leviathan' && (
        <g fill="none" strokeWidth="2" strokeLinecap="round">
          <path d="M10 25C13 13 22 11 29 16C25 18 22 21 24 27C20 24 15 24 10 25Z" fill="#1e798c" stroke="#9bf4fc" />
          <circle cx="23" cy="16" r="1.5" fill={accent} />
        </g>
      )}
      {creatureId === 'ash_imp' && (
        <path d="M14 12L17 17H23L26 12L28 24L20 31L12 24Z" fill="#c9462c" stroke={accent} strokeWidth="1.3" />
      )}
      {creatureId === 'ash_sulfurblade' && (
        <path d="M12 29L28 11M22 11L29 10L28 17M14 23L17 26" fill="none" stroke="#ff9147" strokeWidth="2.2" strokeLinecap="round" />
      )}
      {creatureId === 'ash_hound' && (
        <path d="M11 26L15 15L20 18L25 12L29 22L25 29H15Z" fill="#9c2c24" stroke={accent} strokeWidth="1.5" />
      )}
      {creatureId === 'ash_succubus' && (
        <g fill="none" strokeWidth="2" strokeLinecap="round">
          <path d="M20 9C24 15 27 18 27 23C27 27 24 30 20 30C16 30 13 27 13 23C13 18 16 15 20 9Z" fill="#b83434" stroke="#ff9852" />
          <path d="M11 16L15 19M29 16L25 19" stroke={accent} />
        </g>
      )}
      {creatureId === 'ash_pitlord' && (
        <g fill="#7a1b16" stroke={accent} strokeWidth="1.8">
          <path d="M11 10L15 16H25L29 10L27 24L20 31L13 24Z" />
          <circle cx="17" cy="21" r="1.4" fill="#ffd878" stroke="none" />
          <circle cx="23" cy="21" r="1.4" fill="#ffd878" stroke="none" />
        </g>
      )}
    </svg>
  );
};

export const WarMachineBadge: React.FC<{ id: WarMachineId }> = ({ id }) => {
  const label = id === 'ballista' ? 'Balliste' : id === 'tent' ? 'Heilzelt' : 'Katapult';
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-[#dfd4bd]">
      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[#d9b263]" fill="none" stroke="currentColor" strokeWidth="1.4">
        {id === 'ballista' && <path d="M2 12L14 4M9 4H14V9M3 5L11 13" />}
        {id === 'tent' && <path d="M2 13L8 3L14 13H2ZM8 7V11M6 9H10" />}
        {id === 'catapult' && <path d="M2 13H14M4 13L9 5L12 3M11 3L13 5" />}
      </svg>
      <span>{label}</span>
    </span>
  );
};
