const SITE = 'https://aadhayavyaya.netlify.app';

/** The website asks its own server. Anywhere else, such as inside the Android app, there is none nearby. */
export const serverAddress = () => {
  const { protocol, hostname } = window.location;
  const own = protocol.startsWith('http') && (hostname === 'localhost' || hostname.endsWith('.netlify.app'));
  return own ? '' : SITE;
};
