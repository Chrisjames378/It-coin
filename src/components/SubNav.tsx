import React from 'react';
import { TabType } from '../types';

export interface SubNavItem {
  id: TabType;
  label: string;
}

interface SubNavProps {
  items: SubNavItem[];
  activeTab: TabType;
  onSelect: (tab: TabType) => void;
}

export const SubNav: React.FC<SubNavProps> = ({ items, activeTab, onSelect }) => {
  return (
    <div className="mb-6 flex items-center gap-1 p-1 bg-[#11151c] border border-[#242c38] rounded-lg w-fit max-w-full overflow-x-auto scrollbar-none">
      {items.map((item) => {
        const isActive = item.id === activeTab;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`px-4 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              isActive
                ? 'bg-[#1c2330] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
};
