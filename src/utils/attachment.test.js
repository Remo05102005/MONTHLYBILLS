import readFile, { sizeFor, typeOf } from './attachment';

test('a photo becomes small enough to send, keeps its shape, and a small one stays as it is', () => {
  expect(sizeFor(1080, 1600)).toEqual({ width: 1080, height: 1600 });
  expect(sizeFor(4000, 3000)).toEqual({ width: 1549, height: 1162 });
  expect(sizeFor(1080, 12000)).toEqual({ width: 360, height: 4000 });
  expect(sizeFor(1, 90000)).toEqual({ width: 1, height: 4000 });
});

test.each([
  ['a.PDF', '', 'application/pdf'], ['statement.csv', 'application/vnd.ms-excel', 'text/plain'], ['notes', 'text/markdown', 'text/plain'],
  ['PTT-1.opus', 'audio/ogg; codecs=opus', 'audio/ogg'], ['song', 'audio/mpeg', 'audio/mp3'], ['x.mov', '', 'video/quicktime'],
  ['book.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null], ['app.apk', '', null], ['constructor', '', null], ['', '', null],
])('the type of %s (%s) is %s', (name, type, expected) => {
  expect(typeOf({ name, type })).toBe(expected);
});

test('files go as they are, and what cannot be read says why', async () => {
  const file = (content, name) => new File([content], name);
  expect(await readFile(file('a,b\n1,₹2', 'x.csv'))).toEqual({ mimeType: 'text/plain', name: 'x.csv', data: Buffer.from('a,b\n1,₹2').toString('base64') });
  expect((await readFile(file('%PDF-1.4 hello', 'x.pdf'))).mimeType).toBe('application/pdf');
  await expect(readFile(file('%PDF-1.4 trailer << /Encrypt 5 0 R >>', 'x.pdf'))).rejects.toThrow(/password/);
  await expect(readFile(file('x', 'x.docx'))).rejects.toThrow(/as a PDF/);
  await expect(readFile(file('', 'x.pdf'))).rejects.toThrow(/empty/);
  await expect(readFile(file('x'.repeat(500_001), 'x.txt'))).rejects.toThrow(/500 KB/);
  await expect(readFile(file('x'.repeat(3_000_001), 'x.mp4'))).rejects.toThrow(/3 MB/);
});
