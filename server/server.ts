import { createApp, lakebase, server } from '@databricks/appkit';
import { createServices } from './kb';
import { createAi } from './kb/ai';
import { loadConfig } from './kb/config';
import { dbFromPool } from './kb/db';
import { HttpError } from './kb/errors';
import { registerKnowledgeBase, type Services } from './kb/routes';

const RETRY_MS = 5_000;

createApp({
  plugins: [lakebase(), server()],
  onPluginsReady(appkit) {
    const config = loadConfig();
    const db = dbFromPool(appkit.lakebase.pool);
    const ai = createAi(config);
    let services: Services | undefined;

    // Lakebase scales to zero, so the first connection can time out. Serve the page and keep trying.
    const start = async () => {
      try {
        services = await createServices(db, ai, config);
        console.log(`[weft] Ready. Schema "${config.schema}", chat model "${config.chatEndpoint}".`);
      } catch (err) {
        console.error('[weft] Database setup failed, retrying:', (err as Error).message);
        setTimeout(() => void start(), RETRY_MS);
      }
    };
    void start();

    appkit.server.extend((app) => {
      registerKnowledgeBase(
        app,
        () => {
          if (!services) throw new HttpError(503, 'The database is waking up. This takes a few seconds.');
          return services;
        },
        process.env.NODE_ENV === 'production'
      );
    });
  },
}).catch((err: unknown) => {
  console.error('[weft] Failed to start:', err);
  process.exit(1);
});
