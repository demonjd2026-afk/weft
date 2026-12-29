import {
  Clock3,
  House,
  MessageCircleQuestion,
  Moon,
  NotebookText,
  Plus,
  Search,
  Square,
  Sun,
  Waypoints,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';
import { clock, useElapsed } from '../lib/format';
import { useCreateNote, useLibrary, useTimer } from '../lib/queries';
import type { ShellContext } from '../lib/shell';
import { TAGLINE } from '../lib/tagline';
import { useChat } from '../lib/useChat';
import { AssistantPanel } from './AssistantPanel';
import { CommandPalette } from './CommandPalette';
import { Welcome } from './Welcome';

const mod = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl ';

function useTheme() {
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem('weft-theme');
      if (saved) return saved === 'dark';
    } catch {
      // Storage can be blocked. Dark is the default.
    }
    return true;
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem('weft-theme', dark ? 'dark' : 'light');
    } catch {
      // Same as above.
    }
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

export function Shell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const { data: library } = useLibrary();
  const { stop } = useTimer();
  const { dark, toggle } = useTheme();
  const [searching, setSearching] = useState(false);
  const [asking, setAsking] = useState(false);
  const chat = useChat();
  const create = useCreateNote((note) => void navigate(`/notes/${note.id}`));
  const elapsed = useElapsed(library?.timer?.startedAt);
  const activeTag = pathname.startsWith('/notes') ? params.get('tag') : null;
  const { mutate: createNote } = create;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === 'k') {
        e.preventDefault();
        setSearching((s) => !s);
      } else if (e.key === 'j') {
        e.preventDefault();
        setAsking((a) => !a);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="shell" data-asking={asking}>
      <aside className="sidebar">
        <Link to="/" className="brand" aria-label="Weft, front page">
          <img src="/weft.svg" alt="" width={28} height={28} />
          <span>
            Weft <small>{TAGLINE}</small>
          </span>
        </Link>
        <button type="button" className="new-note" disabled={create.isPending} onClick={() => createNote({})}>
          <Plus size={17} /> New note
        </button>
        <button type="button" className="side-link" onClick={() => setSearching(true)}>
          <Search size={17} /> <span>Search</span> <kbd>{mod}K</kbd>
        </button>
        <nav aria-label="Main">
          <NavLink to="/home" className="side-link">
            <House size={17} /> <span>Home</span>
          </NavLink>
          <NavLink to="/notes" className="side-link">
            <NotebookText size={17} /> <span>Notes</span>
          </NavLink>
          <NavLink to="/weave" className="side-link">
            <Waypoints size={17} /> <span>Weave</span>
          </NavLink>
          <NavLink to="/time" className="side-link">
            <Clock3 size={17} /> <span>Time</span>
          </NavLink>
        </nav>
        <button type="button" className="side-link side-ask" aria-pressed={asking} onClick={() => setAsking((a) => !a)}>
          <MessageCircleQuestion size={17} /> <span>Ask</span> <kbd>{mod}J</kbd>
        </button>

        {library && library.tags.length > 0 && (
          <nav className="side-tags" aria-label="Tags">
            <h2>Tags</h2>
            {library.tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                className={`side-tag c${tag.color}`}
                aria-pressed={activeTag === tag.id}
                onClick={() => void navigate(activeTag === tag.id ? '/notes' : `/notes?tag=${tag.id}`)}
              >
                <i /> <span>{tag.name}</span> <b>{tag.count}</b>
              </button>
            ))}
          </nav>
        )}

        <div className="side-foot">
          {library?.timer && (
            <div className="running">
              <button
                type="button"
                className="running-note"
                onClick={() => void navigate(`/notes/${library.timer?.noteId}`)}
              >
                <strong>{clock(elapsed)}</strong>
                <span>{library.timer.noteTitle || 'Untitled'}</span>
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Stop timer"
                title="Stop timer"
                onClick={() => stop.mutate()}
              >
                <Square size={14} fill="currentColor" />
              </button>
            </div>
          )}
          <button type="button" className="side-link" onClick={toggle}>
            {dark ? <Sun size={17} /> : <Moon size={17} />} <span>{dark ? 'Light theme' : 'Dark theme'}</span>
          </button>
        </div>
      </aside>

      {library?.notes.length === 0 && pathname === '/home' ? (
        <Welcome onCreate={() => createNote({})} />
      ) : (
        <Outlet context={{ chat, createNote, openAssistant: () => setAsking(true) } satisfies ShellContext} />
      )}
      {asking && <AssistantPanel chat={chat} onClose={() => setAsking(false)} />}
      {searching && (
        <CommandPalette
          onClose={() => setSearching(false)}
          onCreate={(title) => createNote({ title })}
          onAsk={() => setAsking(true)}
        />
      )}
    </div>
  );
}
