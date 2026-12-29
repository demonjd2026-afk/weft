import { X } from 'lucide-react';
import { useId, useState } from 'react';
import type { Tag } from '../../../shared/types';
import { LIMITS } from '../../../shared/types';

export function TagInput({
  selected,
  all,
  onChange,
}: {
  selected: Tag[];
  all: Tag[];
  onChange: (names: string[]) => void;
}) {
  const [text, setText] = useState('');
  const listId = useId();
  const names = selected.map((t) => t.name);

  const add = (raw: string) => {
    const name = raw.trim().toLowerCase().replace(/^#/, '');
    setText('');
    if (name && !names.includes(name)) onChange([...names, name]);
  };

  return (
    <div className="tags">
      {selected.map((tag) => (
        <span key={tag.id} className={`tag c${tag.color}`}>
          {tag.name}
          <button
            type="button"
            aria-label={`Remove tag ${tag.name}`}
            onClick={() => onChange(names.filter((n) => n !== tag.name))}
          >
            <X size={12} />
          </button>
        </span>
      ))}
      {names.length < LIMITS.tagsPerNote && (
        <input
          value={text}
          list={listId}
          maxLength={LIMITS.tag}
          placeholder="Add tag"
          aria-label="Add tag"
          onChange={(e) => {
            // Picking from the datalist fills the whole name at once.
            const picked = !(e.nativeEvent as InputEvent).inputType && all.some((t) => t.name === e.target.value);
            if (picked || e.target.value.endsWith(',')) add(e.target.value.replace(/,$/, ''));
            else setText(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add(text);
            else if (e.key === 'Backspace' && !text && names.length > 0) onChange(names.slice(0, -1));
          }}
          onBlur={() => add(text)}
        />
      )}
      <datalist id={listId}>
        {all
          .filter((t) => !names.includes(t.name))
          .map((t) => (
            <option key={t.id} value={t.name} />
          ))}
      </datalist>
    </div>
  );
}
