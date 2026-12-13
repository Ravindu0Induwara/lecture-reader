export interface SubjectColorStyle {
  badge: string;
  dot: string;
  border: string;
}

const COLOR_MAP: Record<string, SubjectColorStyle> = {
  indigo: {
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60',
    dot: 'bg-indigo-500',
    border: 'border-l-indigo-500',
  },
  emerald: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
    dot: 'bg-emerald-500',
    border: 'border-l-emerald-500',
  },
  amber: {
    badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
    dot: 'bg-amber-500',
    border: 'border-l-amber-500',
  },
  rose: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60',
    dot: 'bg-rose-500',
    border: 'border-l-rose-500',
  },
  sky: {
    badge: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60',
    dot: 'bg-sky-500',
    border: 'border-l-sky-500',
  },
  violet: {
    badge: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/60',
    dot: 'bg-violet-500',
    border: 'border-l-violet-500',
  },
  teal: {
    badge: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/60',
    dot: 'bg-teal-500',
    border: 'border-l-teal-500',
  },
  orange: {
    badge: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/60',
    dot: 'bg-orange-500',
    border: 'border-l-orange-500',
  },
};

export function getSubjectColor(color?: string): SubjectColorStyle {
  return (color && COLOR_MAP[color]) || COLOR_MAP.indigo;
}
