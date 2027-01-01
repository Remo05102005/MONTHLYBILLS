/** For the checks: Netlify's storage, in memory. Only what backup.mjs uses of it. */
export const memoryStore = () => {
  const saved = new Map();
  let count = 0;
  const set = async (key, value, { onlyIfNew, onlyIfMatch } = {}) => {
    const old = saved.get(key);
    if ((onlyIfNew && old) || (onlyIfMatch && old?.etag !== onlyIfMatch)) return { modified: false };
    const etag = `"${count += 1}"`;
    saved.set(key, { value, etag });
    return { modified: true, etag };
  };
  return {
    saved,
    set,
    setJSON: (key, value) => set(key, JSON.stringify(value)),
    get: async (key, { type } = {}) => { const found = saved.get(key); return found ? (type === 'json' ? JSON.parse(found.value) : found.value) : null; },
    getWithMetadata: async (key) => { const found = saved.get(key); return found ? { data: found.value, etag: found.etag, metadata: {} } : null; },
    list: async ({ prefix }) => ({ blobs: [...saved.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })) }),
  };
};
