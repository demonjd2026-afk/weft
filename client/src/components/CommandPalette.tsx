import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import {
  Clock3,
  FileText,
  House,
  MessageCircleQuestion,
  NotebookText,
  Plus,
  Search,
  Sparkles,
  Waypoints,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../lib/api';
import { useLibrary, useLoadSamples } from '../lib/queries';

const why = { meaning: 'Similar meaning', words: 'Same words', both: 'Words and meaning' };

export function CommandPalette({
  onClose,
  onCreate,
  onAsk,
}: {
  onClose: () => void;
  onCreate: (title: string) => void;
  onAsk: () => void;
}) {
  const navigate = useNavigate();
  const samples = useLoadSamples();
  const { data: library } = useLibrary();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState({ list: '', id: '' });
  useEffect(() => {
    const wait = window.setTimeout(() => setQuery(text.trim()), 250);
    return () => window.clearTimeout(wait);
  }, [text]);

  const { data: found, isFetching } = useQuery({
    queryKey: ['search', query],
    queryFn: ({ signal }) => api.search(query, signal),
    enabled: query.length > 2,
    placeholderData: (old) => old,
  });

  const typed = text.trim().toLowerCase();
  const titles = (library?.notes ?? []).filter((n) => n.title.toLowerCase().includes(typed)).slice(0, typed ? 5 : 7);
  const hits = query.length > 2 && typed ? (found?.hits ?? []).filter((h) => !titles.some((t) => t.id === h.id)) : [];
  const commands = [
    { id: 'new', name: 'New note', icon: Plus, run: () => onCreate('') },
    ...(library?.notes.length === 0
      ? [{ id: 'samples', name: 'Load sample notes', icon: Sparkles, run: () => samples.mutate() }]
      : []),
    { id: 'ask', name: 'Ask your notes', icon: MessageCircleQuestion, run: onAsk },
    { id: 'home', name: 'Go to Home', icon: House, run: () => void navigate('/home') },
    { id: 'notes', name: 'Go to Notes', icon: NotebookText, run: () => void navigate('/notes') },
    { id: 'weave', name: 'Go to Weave', icon: Waypoints, run: () => void navigate('/weave') },
    { id: 'time', name: 'Go to Time', icon: Clock3, run: () => void navigate('/time') },
  ].filter((c) => c.name.toLowerCase().includes(typed));
  // New results put the highlight back on the first match.
  const ids = [...titles, ...hits, ...commands].map((n) => n.id);
  const list = ids.join();
  const highlighted = picked.list === list ? picked.id : (ids[0] ?? 'create');
  const go = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <Command.Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      label="Search notes"
      shouldFilter={false}
      value={highlighted}
      onValueChange={(id) => setPicked({ list, id })}
      overlayClassName="palette-veil"
      contentClassName="palette"
    >
      <div className="palette-input" data-busy={isFetching}>
        <Search size={18} />
        <Command.Input
          value={text}
          onValueChange={setText}
          maxLength={200}
          placeholder="Search by words or by meaning"
        />
      </div>
      <Command.List>
        {titles.length > 0 && (
          <Command.Group heading={typed ? 'Titles' : 'Recent'}>
            {titles.map((n) => (
              <Command.Item key={n.id} value={n.id} onSelect={go(() => void navigate(`/notes/${n.id}`))}>
                <FileText size={16} />
                <span>
                  <strong>{n.title || 'Untitled'}</strong>
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {hits.length > 0 && (
          <Command.Group heading="Inside your notes">
            {hits.map((h) => (
              <Command.Item key={h.id} value={h.id} onSelect={go(() => void navigate(`/notes/${h.id}`))}>
                <FileText size={16} />
                <span>
                  <strong>{h.title || 'Untitled'}</strong>
                  <small>{h.snippet}</small>
                </span>
                <em>{why[h.matchedBy]}</em>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {commands.length > 0 && (
          <Command.Group heading="Actions">
            {commands.map(({ id, name, icon: Icon, run }) => (
              <Command.Item key={id} value={id} onSelect={go(run)}>
                <Icon size={16} /> <span>{name}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {typed && (
          <Command.Group heading="Create">
            <Command.Item value="create" onSelect={go(() => onCreate(text.trim()))}>
              <Plus size={16} />
              <span>
                New note called <strong>{text.trim()}</strong>
              </span>
            </Command.Item>
          </Command.Group>
        )}
        {found?.wordsOnly && typed && (
          <p className="palette-note">Search by meaning is unavailable right now, so these match by words.</p>
        )}
      </Command.List>
    </Command.Dialog>
  );
}
