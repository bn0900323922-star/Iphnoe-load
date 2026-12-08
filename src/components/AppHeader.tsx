import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { PhoneStatusBar } from './PhoneStatusBar';

interface AppHeaderProps {
  timeText: string;
  title: string;
  onBack: () => void;
  backLabel?: string;
  rightSlot?: React.ReactNode;
  bgClass?: string;
  tone?: 'light' | 'dark';
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  timeText,
  title,
  onBack,
  backLabel = '桌面',
  rightSlot,
  bgClass,
}) => {
  const headerBg = bgClass ? bgClass.replace(/bg-white|bg-\[#0A0F24\]/g, 'bg-black').replace(/border-\[#ECEEF2\]/g, 'border-zinc-800') : 'bg-black border-zinc-800';
  return (
    <div className={`${headerBg} border-b shrink-0 z-20`}>
      <PhoneStatusBar timeText={timeText} tone="light" />
      <div className="h-[50px] px-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label={`返回${backLabel}`}
          className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-0.5 text-sm font-bold rounded-xl transition-colors shrink-0 text-zinc-200 hover:text-white hover:bg-zinc-900"
        >
          <ChevronLeft className="w-5 h-5" />
          <span>{backLabel}</span>
        </button>
        <h1 className="text-[15.5px] font-extrabold tracking-tight truncate text-center text-white">
          {title}
        </h1>
        <div className="min-w-[44px] flex items-center justify-end shrink-0">
          {rightSlot}
        </div>
      </div>
    </div>
  );
};
