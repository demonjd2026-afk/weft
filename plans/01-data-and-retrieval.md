# Data and retrieval

All state lives in one Lakebase schema, `kb`, created by the app on first start. The app's service principal therefore owns it and needs no manual grants.

| Table               | Holds                                                                      |
| ------------------- | -------------------------------------------------------------------------- |
| `notes`             | Text, priority, pin, summary, revision                                     |
| `tags`, `note_tags` | Tags and their thread colour                                               |
| `links`             | Titles referenced with `[[ ]]`                                             |
| `chunks`            | Passages, their `vector(1024)` and their `tsvector`                        |
| `time_entries`      | Timer sessions. A partial unique index allows one running timer per person |
| `messages`          | Conversation and citations                                                 |
| `migrations`        | Applied schema versions                                                    |

## Decisions

- **Saving never waits for a model.** The transaction writes the passages, which are searchable by words at once. Embedding follows, and a question waits for it.
- **An edit re-embeds only changed passages.** Unchanged ones carry their vector over.
- **Embedding keeps under the workspace limit.** Passages go out five at a time at about half the allowed rate, and a refusal is retried twice.
- **Weak matches are left out.** Something is always the closest, so notes under 0.5 similarity are never called similar.
- **No HNSW index.** Searches are filtered to one person, and an approximate index filters after picking neighbours, which can lose results.
- **Revisions stop lost updates.** A stale text edit gets a 409 instead of overwriting newer text.
