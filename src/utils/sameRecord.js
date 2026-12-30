// The database drops empty values and keeps no order of names, so records are compared without both.
const plain = (value) => {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== 'object') return value;
  const names = Object.keys(value).filter((name) => plain(value[name]) !== undefined).sort();
  return names.length ? names.map((name) => [name, plain(value[name])]) : undefined;
};

export const sameRecord = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
