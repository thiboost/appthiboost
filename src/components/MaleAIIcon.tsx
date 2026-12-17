import React from 'react';
const thiboostAILogoImg = '/assets/thiboost_ai_logo_1795483245610.jpg';

interface MaleAIIconProps {
  className?: string;
  bare?: boolean;
}

export const MaleAIIcon: React.FC<MaleAIIconProps> = ({
  className = 'w-5 h-5',
  bare = false,
}) => {
  if (bare) {
    return (
      <img
        src={thiboostAILogoImg}
        alt="Logo ThiBoost AI"
        className={`object-cover select-none ${className}`}
        referrerPolicy="no-referrer"
      />
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden border border-amber-400/75 bg-slate-950 shadow-xs shadow-amber-500/20 shrink-0 ${className}`}
    >
      <img
        src={thiboostAILogoImg}
        alt="Logo ThiBoost AI"
        className="w-full h-full object-cover select-none"
        referrerPolicy="no-referrer"
      />
    </span>
  );
};
