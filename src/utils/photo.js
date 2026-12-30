// Makes a photo small enough to send, and still sharp enough to read a bill.
// Sizes go by area, because a payment screenshot or a long bill can be very tall and narrow.

const MAX_AREA = 1_800_000;
const MAX_SIDE = 4000;
const MAX_LENGTH = 1_200_000; // characters. The server takes 2,000,000 with everything else in the question

export const sizeFor = (width, height) => {
  const scale = Math.min(1, Math.sqrt(MAX_AREA / (width * height)), MAX_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

export const photoUrl = ({ mimeType, data }) => `data:${mimeType};base64,${data}`;

const load = (url) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('This is not a picture that the browser can open'));
  image.src = url;
});

/** A file that the person picked, as { mimeType, data }. Fails when it is not a picture. */
export default async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = await load(url);
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('The picture is empty');
    const { width, height } = sizeFor(image.naturalWidth, image.naturalHeight);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff'; // a JPEG has no see-through parts: they would turn black
    pen.fillRect(0, 0, width, height);
    pen.drawImage(image, 0, 0, width, height);
    for (const quality of [0.8, 0.6, 0.4]) {
      const [, data] = canvas.toDataURL('image/jpeg', quality).split('base64,');
      if (data && data.length <= MAX_LENGTH) return { mimeType: 'image/jpeg', data };
    }
    throw new Error('The picture could not be made small enough');
  } finally {
    URL.revokeObjectURL(url);
  }
}
