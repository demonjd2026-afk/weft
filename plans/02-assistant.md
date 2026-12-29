# Assistant

1. Embed anything still pending, then embed the question.
2. Rank passages by cosine distance and by full text, and merge with reciprocal rank fusion.
3. Send the top 8 passages, an index of recent notes (priority, tags, time) and the last 6 messages.
4. Stream the answer. Keep only citations the answer used.
5. Store the exchange.

If the embedding model is unavailable, the call stops within 8 seconds, search carries on with words, and the model is left alone for 20 seconds before the next try.
