import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: number | string;
  icon: LucideIcon;
  colorVariant: 'slate' | 'amber' | 'emerald' | 'rose';
  subtext?: string;
  onClick?: () => void;
  active?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  icon: Icon,
  colorVariant,
  subtext,
  onClick,
  active,
}) => {
  const styles = {
    slate: {
      bg: 'bg-white',
      border: active ? 'border-slate-900 ring-2 ring-slate-900/10' : 'border-slate-200/80 hover:border-slate-300',
      iconBg: 'bg-slate-100 text-slate-700',
      valueColor: 'text-slate-900',
    },
    amber: {
      bg: 'bg-white',
      border: active ? 'border-amber-500 ring-2 ring-amber-500/10' : 'border-slate-200/80 hover:border-amber-300',
      iconBg: 'bg-amber-50 text-amber-600',
      valueColor: 'text-amber-700',
    },
    emerald: {
      bg: 'bg-white',
      border: active ? 'border-emerald-500 ring-2 ring-emerald-500/10' : 'border-slate-200/80 hover:border-emerald-300',
      iconBg: 'bg-emerald-50 text-emerald-600',
      valueColor: 'text-emerald-700',
    },
    rose: {
      bg: 'bg-white',
      border: active ? 'border-rose-500 ring-2 ring-rose-500/10' : 'border-slate-200/80 hover:border-rose-300',
      iconBg: 'bg-rose-50 text-rose-600',
      valueColor: 'text-rose-700',
    },
  }[colorVariant];

  return (
    <div
      onClick={onClick}
      className={`${styles.bg} ${styles.border} p-5 rounded-xl border shadow-xs transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:shadow-md' : ''
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{label}</span>
        <div className={`p-2 rounded-lg ${styles.iconBg}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <span className={`text-3xl font-extrabold tracking-tight ${styles.valueColor}`}>
          {value}
        </span>
        {subtext && <span className="text-xs font-medium text-slate-400">{subtext}</span>}
      </div>
    </div>
  );
};
