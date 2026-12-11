// Creates the single store + gateway used by the whole app.
import { openStorage } from './storage.js';
import { chooseCloud } from './cloud.js';
import { createStore, createGateway } from './store.js';

let booted = null;

export function bootstrap() {
  if (!booted) {
    booted = (async () => {
      const [storage, cloud] = await Promise.all([openStorage(), chooseCloud()]);
      const store = createStore({ storage, cloud });
      const gateway = createGateway({ cloud });
      await store.init();
      gateway.start();
      if (typeof window !== 'undefined') window.__careflow = { store, gateway }; // handy for demos and tests
      return { store, gateway, cloud };
    })();
  }
  return booted;
}
