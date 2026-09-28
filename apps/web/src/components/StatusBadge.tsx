import React from 'react';
import { CheckCircle2, Clock, XCircle, AlertTriangle } from 'lucide-react';
import { ConfirmationStatus } from '../types';

interface StatusBadgeProps {
  status: ConfirmationStatus | string;
  size?: 'sm' | 'md' | 'lg';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const normalized = status.toUpperCase();

  const sizeClasses = {
    sm: 'text-[11px] px-2 py-0.5 space-x-1',
    md: 'text-xs px-2.5 py-1 space-x-1.5 font-semibold',
    lg: 'text-sm px-3.5 py-1.5 space-x-2 font-bold',
  };

  if (normalized === 'CONFIRMED') {
    return (
      <span
        className={`inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-xs ${sizeClasses[size]}`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        <span>CONFIRMED</span>
      </span>
    );
  }

  if (normalized === 'CANCELLED') {
    return (
      <span
        className={`inline-flex items-center rounded-full bg-rose-50 text-rose-700 border border-rose-200/80 shadow-xs ${sizeClasses[size]}`}
      >
        <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
        <span>CANCELLED</span>
      </span>
    );
  }

  if (normalized === 'FAILED') {
    return (
      <span
        className={`inline-flex items-center rounded-full bg-amber-50 text-amber-700 border border-amber-200/80 shadow-xs ${sizeClasses[size]}`}
      >
        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span>FAILED</span>
      </span>
    );
  }

  // Default: PENDING
  return (
    <span
      className={`inline-flex items-center rounded-full bg-amber-50 text-amber-800 border border-amber-300/80 shadow-xs ${sizeClasses[size]}`}
    >
      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 animate-pulse" />
      <span>PENDING</span>
    </span>
  );
};

export const CodBadge: React.FC<{ isCOD: boolean }> = ({ isCOD }) => {
  if (isCOD) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-slate-900 text-white tracking-wide">
        COD
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600">
      PREPAID
    </span>
  );
};
