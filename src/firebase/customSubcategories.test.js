const mockChanges = [];
jest.mock('./config', () => ({ realtimeDb: {} }));
jest.mock('firebase/database', () => ({ ref: (db, path) => path, update: async (path, changes) => { mockChanges.push([path, changes]); } }));

const { renameCustomSubcategory } = require('./customSubcategories');

test('a rename is one step, and changing only capitals does not delete the name', async () => {
  await renameCustomSubcategory('u1', 'Others', { name: 'Gym', createdAt: 'then' }, 'Yoga');
  expect(mockChanges.pop()).toEqual(['users/u1/customSubcategories/Others', { gym: null, Gym: null, yoga: { name: 'Yoga', createdAt: 'then' } }]);
  await renameCustomSubcategory('u1', 'Others', { name: 'gym', createdAt: 'then' }, 'GYM');
  expect(mockChanges.pop()[1]).toEqual({ gym: { name: 'GYM', createdAt: 'then' } });
  await renameCustomSubcategory('u1', 'Others', { name: 'A/C', createdAt: 'then' }, 'Fan');
  expect(mockChanges.pop()[1]).toEqual({ 'a-slash-c': null, fan: { name: 'Fan', createdAt: 'then' } });
});
