import { Check } from 'lucide-react';
import { Link } from 'react-router';
import type { Task } from '../../../shared/types';
import { useSetTask } from '../lib/queries';

export function TaskList({ tasks }: { tasks: Task[] }) {
  const setTask = useSetTask();
  return (
    <ul className="task-list">
      {tasks.map((task) => (
        <li key={`${task.noteId}:${task.line}`} data-done={task.done}>
          <button
            type="button"
            role="checkbox"
            aria-checked={task.done}
            aria-label={task.text}
            className={`tick p${task.priority}`}
            onClick={() => setTask.mutate({ task, done: !task.done })}
          >
            <Check size={13} strokeWidth={3.5} />
          </button>
          <span>{task.text.replace(/\[\[([^[\]]+)\]\]/g, '$1')}</span>
          <Link to={`/notes/${task.noteId}`}>{task.noteTitle || 'Untitled'}</Link>
        </li>
      ))}
    </ul>
  );
}
