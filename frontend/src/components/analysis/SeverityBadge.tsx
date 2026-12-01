import React from 'react';
import { ShieldAlert, AlertTriangle, Info, AlertCircle } from 'lucide-react';

interface SeverityBadgeProps {
  severity: string;
  size?: 'sm' | 'md';
}

export const SeverityBadge: React.FC<SeverityBadgeProps> = ({ severity, size = 'md' }) => {
  const sev = severity.toLowerCase();

  const getStyle = () => {
    switch (sev) {
      case 'high':
      case 'error':
        return {
          bg: 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400',
          icon: ShieldAlert,
          label: sev === 'error' ? 'Error' : 'High Severity'
        };
      case 'medium':
      case 'warning':
        return {
          bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400',
          icon: AlertTriangle,
          label: sev === 'warning' ? 'Warning' : 'Medium Severity'
        };
      case 'low':
      case 'info':
        return {
          bg: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400',
          icon: Info,
          label: sev === 'info' ? 'Info' : 'Low Severity'
        };
      default:
        return {
          bg: 'bg-rv-beige/40 dark:bg-rv-darkSurface2 border-rv-beige dark:border-rv-darkBorder text-rv-brown dark:text-rv-darkText',
          icon: AlertCircle,
          label: severity
        };
    }
  };

  const { bg, icon: Icon, label } = getStyle();
  const textClass = size === 'sm' ? 'text-[10px] px-1.5 py-0.5' : 'text-xs px-2.5 py-1';

  return (
    <span className={`inline-flex items-center gap-1 font-semibold rounded-md border ${bg} ${textClass}`}>
      <Icon className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      <span>{label}</span>
    </span>
  );
};
