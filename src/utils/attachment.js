// Gets a file ready for the assistant: { mimeType, data, name }, with data in base64.
// Pictures become small enough to send, and stay sharp enough to read a bill. Their size goes by area, because a
// payment screenshot or a long bill can be very tall and narrow. Everything else goes as it is, up to MAX_BYTES.

const MAX_AREA = 1_800_000;
const MAX_SIDE = 4000;
const MAX_PICTURE = 1_200_000; // characters
const MAX_BYTES = 3_000_000; // Netlify takes 6 MB in all, and base64 adds a third. The server's own limit fits this
const MAX_TEXT = 500_000; // much more text than this is more than a free AI key takes in a minute

// What Gemini reads (ai.google.dev, December 2026). By the ending too: phones often do not say what a file is.
const TYPES = {
  pdf: 'application/pdf',
  heic: 'image/heic', heif: 'image/heif',
  mp3: 'audio/mp3', m4a: 'audio/m4a', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp', mpg: 'video/mpeg', mpeg: 'video/mpeg',
  txt: 'text/plain', csv: 'text/plain', tsv: 'text/plain', md: 'text/plain', json: 'text/plain', xml: 'text/plain', html: 'text/plain', htm: 'text/plain',
};
const SAME = { 'audio/mpeg': 'audio/mp3', 'audio/x-m4a': 'audio/m4a', 'audio/mp4': 'audio/m4a', 'audio/x-wav': 'audio/wav', 'audio/opus': 'audio/ogg' };

/** The type under which Gemini knows a file, or null when it cannot read it. */
export const typeOf = ({ name = '', type = '' }) => {
  const ending = name.split('.').pop().toLowerCase();
  if (Object.keys(TYPES).includes(ending)) return TYPES[ending];
  const said = type.split(';')[0].toLowerCase();
  const known = Object.keys(SAME).includes(said) ? SAME[said] : said;
  if (known.startsWith('text/') || known === 'application/json') return 'text/plain';
  return Object.values(TYPES).includes(known) ? known : null;
};

/** A problem that the person can do something about. Its words are shown as they are. */
export class FileError extends Error {}
const CANNOT_OPEN = 'This file could not be opened. Please try another one.';

export const sizeFor = (width, height) => {
  const scale = Math.min(1, Math.sqrt(MAX_AREA / (width * height)), MAX_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

export const isPicture = ({ mimeType }) => mimeType === 'image/jpeg';
export const fileUrl = ({ mimeType, data }) => `data:${mimeType};base64,${data}`;

const load = (url) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new FileError(CANNOT_OPEN));
  image.src = url;
});

const readPicture = async (file) => {
  const url = URL.createObjectURL(file);
  try {
    const image = await load(url);
    if (!image.naturalWidth || !image.naturalHeight) throw new FileError(CANNOT_OPEN);
    const { width, height } = sizeFor(image.naturalWidth, image.naturalHeight);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff'; // a JPEG has no see-through parts: they would turn black
    pen.fillRect(0, 0, width, height);
    pen.drawImage(image, 0, 0, width, height);
    for (const quality of [0.8, 0.6, 0.4]) {
      const [, data] = canvas.toDataURL('image/jpeg', quality).split('base64,');
      if (data && data.length <= MAX_PICTURE) return { mimeType: 'image/jpeg', data };
    }
    throw new FileError(CANNOT_OPEN);
  } finally {
    URL.revokeObjectURL(url);
  }
};

const readAs = (file, how) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new FileError(CANNOT_OPEN));
  reader[how](file);
});

/** A file that the person picked. Fails with a FileError that says what is wrong with it. */
export default async function readFile(file) {
  const name = String(file.name || 'File').slice(0, 100);
  const mimeType = typeOf(file);
  if (file.type.startsWith('image/') || mimeType?.startsWith('image/')) {
    try {
      return { ...(await readPicture(file)), name };
    } catch (error) {
      // Not every browser can open the photos of an iPhone, but Gemini can.
      if (!mimeType) throw error;
    }
  }
  if (!mimeType) throw new FileError('This type of file cannot be read. Photos, PDF, text, CSV, audio and video work. Save an Excel or Word file as a PDF first.');
  if (!file.size) throw new FileError('This file is empty.');
  const limit = mimeType === 'text/plain' ? MAX_TEXT : MAX_BYTES;
  if (file.size > limit) throw new FileError(`This file is too large. It can have up to ${limit === MAX_TEXT ? '500 KB' : '3 MB'}.`);
  // Bank statements often have a password, and then nobody but the person can read them.
  if (mimeType === 'application/pdf' && /\/Encrypt\b/.test(await readAs(file, 'readAsBinaryString'))) {
    throw new FileError('This PDF is locked with a password. Save a copy without the password first.');
  }
  const data = (await readAs(file, 'readAsDataURL')).split('base64,')[1];
  if (!data) throw new FileError(CANNOT_OPEN);
  return { mimeType, data, name };
}
