const mockChanges = [];
jest.mock('./config', () => ({ realtimeDb: {}, auth: { currentUser: { uid: 'u1' } } }));
jest.mock('firebase/database', () => ({ ref: (db, path) => path, update: async (path, changes) => { mockChanges.push([path, changes]); } }));

const { renameCustomSubcategory } = require('./customSubcategories');
const at = (names) => ['users/u1', Object.fromEntries(Object.entries(names).map(([key, value]) => [`customSubcategories/Others/${key}`, value]))];

test('a rename is one step, and changing only capitals does not delete the name', async () => {
  await renameCustomSubcategory('u1', 'Others', { name: 'Gym', createdAt: 'then' }, 'Yoga');
  expect(mockChanges.pop()).toEqual(at({ gym: null, Gym: null, yoga: { name: 'Yoga', createdAt: 'then' } }));
  await renameCustomSubcategory('u1', 'Others', { name: 'gym', createdAt: 'then' }, 'GYM');
  expect(mockChanges.pop()).toEqual(at({ gym: { name: 'GYM', createdAt: 'then' } }));
  await renameCustomSubcategory('u1', 'Others', { name: 'A/C', createdAt: 'then' }, 'Fan');
  expect(mockChanges.pop()).toEqual(at({ 'a-slash-c': null, fan: { name: 'Fan', createdAt: 'then' } }));
});
