import { useMemo } from 'react';
import { useLibrary, useTime } from './queries';

/** The time report joined with note colours, ready to draw. */
export function useWeek() {
  const { data: library } = useLibrary();
  const { data: report, error } = useTime();
  const week = useMemo(() => {
    if (!report || !library) return null;
    const tags = new Map(library.tags.map((t) => [t.id, t]));
    const firstTag = new Map(library.notes.map((n) => [n.id, tags.get(n.tagIds[0])]));
    const colorOf = (noteId: string) => `c${firstTag.get(noteId)?.color ?? 'none'}`;
    const sum = (key: (noteId: string) => string) => {
      const totals = new Map<string, number>();
      for (const e of report.days.flatMap((d) => d.entries))
        totals.set(key(e.noteId), (totals.get(key(e.noteId)) ?? 0) + e.seconds);
      return [...totals].sort((a, b) => b[1] - a[1]);
    };
    const titles = new Map(report.days.flatMap((d) => d.entries.map((e) => [e.noteId, e.title || 'Untitled'])));
    const days = report.days.map((d) => ({ ...d, total: d.entries.reduce((s, e) => s + e.seconds, 0) }));
    return {
      days,
      colorOf,
      total: days.reduce((s, d) => s + d.total, 0),
      peak: Math.max(1, ...days.map((d) => d.total)),
      notes: sum((id) => id).map(([id, seconds]) => ({
        id,
        seconds,
        title: titles.get(id) ?? 'Untitled',
        color: colorOf(id),
      })),
      tags: sum((id) => firstTag.get(id)?.id ?? '').map(([id, seconds]) => ({
        id,
        seconds,
        name: tags.get(id)?.name ?? 'No tag',
        color: `c${tags.get(id)?.color ?? 'none'}`,
      })),
    };
  }, [report, library]);
  return { week, error };
}

export const weekday = (day: string, style: 'short' | 'long') =>
  new Intl.DateTimeFormat('en', { weekday: style, timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
