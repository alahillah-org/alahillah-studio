// Vitest runs server actions outside Next's react-server environment, where `server-only` would
// throw on import. The database tests alias it to this empty module.
export {};
