import { sizeFor } from './photo';

test('a photo becomes small enough to send, keeps its shape, and a small one stays as it is', () => {
  expect(sizeFor(1080, 1600)).toEqual({ width: 1080, height: 1600 });
  expect(sizeFor(4000, 3000)).toEqual({ width: 1549, height: 1162 });
  expect(sizeFor(1080, 12000).height).toBeLessThanOrEqual(4000); // a long bill keeps as much width as possible
  expect(sizeFor(1080, 12000).width).toBe(360);
  expect(sizeFor(1, 90000)).toEqual({ width: 1, height: 4000 });
});
