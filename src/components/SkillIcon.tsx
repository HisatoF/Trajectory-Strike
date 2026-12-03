import React from 'react';
import { SkillId } from '../game/types';

interface SkillIconProps {
  skillId: SkillId;
  className?: string;
}

export const SkillIcon: React.FC<SkillIconProps> = ({
  skillId,
  className = 'w-6 h-6',
}) => {
  switch (skillId) {
    case 'dash_slash':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 19L19 4M19 4H11M19 4V12"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5 13C8.5 11.5 11.5 8.5 13 5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.65"
          />
        </svg>
      );
    case 'slash_wave':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M7 5C14 7 18 11.5 18 12C18 12.5 14 17 7 19C10.5 15 11.5 9 7 5Z"
            fill="currentColor"
            fillOpacity="0.25"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M3 12H9"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'meteor_trap':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle
            cx="12"
            cy="14"
            r="7"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray="3 2"
          />
          <circle cx="12" cy="14" r="3" fill="currentColor" />
          <path
            d="M12 3V7"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'step_evade':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 16C7 9 12 7 20 8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M16 5L20 8L16 11"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="7"
            cy="15"
            r="2.5"
            stroke="currentColor"
            strokeWidth="1.6"
            opacity="0.6"
          />
        </svg>
      );
    case 'energy_shield':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M5 17C8 10 16 10 19 17"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M12 4V9M8 6L10 9M16 6L14 9"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.7"
          />
        </svg>
      );
    case 'parry_stance':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3L20 12L12 21L4 12L12 3Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M9 12L12 9L15 12L12 15L9 12Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'gravity_well':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r="8.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />
          <circle
            cx="12"
            cy="12"
            r="4.5"
            stroke="currentColor"
            strokeWidth="1.8"
            opacity="0.8"
          />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" />
        </svg>
      );
    case 'dash_cross':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M3 20L12 11" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeDasharray="3 2" />
          <path d="M11 4L20 13M20 4L11 13" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="15.5" cy="8.5" r="5.5" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.45" />
        </svg>
      );
    case 'boomerang_blade':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M5 17C5 9 11 5 19 6C15 10 14 14 17 19C12 18 8 15 5 17Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M14 14L7 19" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="2 2" />
        </svg>
      );
    case 'anchor_hook':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 20L15 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 2" />
          <path d="M12 6L18 6L18 12" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18 6L13 11M9 11L7 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'mirage_step':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="6.5" cy="16.5" r="3.2" stroke="currentColor" strokeWidth="1.8" strokeDasharray="2 2" />
          <path d="M9 14C12 9 15 7 20 8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="18.5" cy="8" r="2.8" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case 'shockwave':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="3" fill="currentColor" />
          <circle cx="12" cy="12" r="6.5" stroke="currentColor" strokeWidth="2" />
          <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 2" />
        </svg>
      );
    case 'smoke_decoy':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M7 17H17C19 17 20 15.5 20 14C20 12.2 18.5 11 16.8 11C16.3 8.2 13.8 6.5 11.2 7C9.1 7.4 7.7 9.1 7.5 11.2C5.6 11.4 4 12.8 4 14.5C4 16 5.3 17 7 17Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="13" r="1.5" fill="currentColor" />
        </svg>
      );
    case 'chrono_field':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
          <path d="M12 7V12L15.5 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'ult_cross_slash':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 20L20 4M4 4L20 20"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <polygon points="12,2 14.5,9.5 22,12 14.5,14.5 12,22 9.5,14.5 2,12 9.5,9.5" fill="currentColor" fillOpacity="0.28" />
        </svg>
      );
    case 'ult_arc_nova':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2" />
          <circle cx="12" cy="12" r="4" fill="currentColor" />
          <path d="M12 1V5M12 19V23M1 12H5M19 12H23" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'ult_gravity_collapse':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.9" strokeDasharray="3 2" />
          <circle cx="12" cy="12" r="4" fill="currentColor" />
          <path d="M5 5L8.5 8.5M19 5L15.5 8.5M5 19L8.5 15.5M19 19L15.5 15.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'ult_twin_phantom':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 19C5 11 10 6 19 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M5 20C13 19 18 14 20 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 2" />
          <polygon points="19,4 14,5 18,9" fill="currentColor" />
        </svg>
      );
  }
};
