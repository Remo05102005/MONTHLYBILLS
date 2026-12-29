const mockPrompts = [];
jest.mock('../config/apiKeys', () => ({ GEMINI_API_KEY: 'x' }));
jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: function GoogleGenerativeAI() {
    this.getGenerativeModel = () => ({
      generateContent: async ({ contents }) => { mockPrompts.push(contents[0].parts[0].text); return { response: { text: () => 'answer' } }; },
    });
  },
}));
let mockRecords = {};
jest.mock('../firebase/transactions', () => ({ fetchTransactionsByDateRange: async () => mockRecords }));
const mockChanges = [];
jest.mock('../firebase/config', () => ({ realtimeDb: {} }));
jest.mock('firebase/database', () => ({ ref: (db, path) => path, update: async (path, changes) => { mockChanges.push([path, changes]); } }));

const ai = require('./genaiService').default;
const { getUserContextData } = require('./contextService');
const { renameCustomSubcategory } = require('../firebase/customSubcategories');

test('the assistant gets the totals of all transactions, and salary is not an expense', async () => {
  const many = Array.from({ length: 250 }, (_, i) => ({ type: 'expense', category: 'Milk', amount: 10, date: new Date(2026, 5, 1 + (i % 28)).toISOString() }));
  await ai.getResponse('how much on food', [...many, { type: 'income', category: 'Salary', amount: 5000, date: new Date(2026, 5, 1).toISOString() }], { conversationContext: 'Previous conversation:\nuser: hello' });
  const prompt = mockPrompts.pop();
  expect(prompt).toContain('Expenses: ₹2,500');
  expect(prompt).toContain('Income: ₹5,000');
  expect(prompt).toContain('- Milk: ₹2,500');
  expect(prompt).not.toContain('- Salary');
  expect(prompt).toContain('user: hello');
});

test('a changed amount is not answered from the cache', async () => {
  const one = (amount) => [{ type: 'expense', category: 'Milk', amount, date: '2026-06-01T06:00:00.000Z' }];
  await ai.getResponse('total?', one(10));
  await ai.getResponse('total?', one(20));
  expect(mockPrompts.pop()).toContain('Expenses: ₹20');
});

test('expenses of the last day of the month are included', async () => {
  const now = new Date();
  mockRecords = { a: { type: 'expense', category: 'Milk', amount: 1, date: new Date(now.getFullYear(), now.getMonth() + 1, 0, 21, 30).toISOString() } };
  expect((await getUserContextData('u1', { timeline: 'thisMonth' })).transactions).toHaveLength(1);
});

test('a rename is one step, and changing only capitals does not delete the name', async () => {
  await renameCustomSubcategory('u1', 'Others', { name: 'Gym', createdAt: 'then' }, 'Yoga');
  expect(mockChanges.pop()).toEqual(['users/u1/customSubcategories/Others', { gym: null, Gym: null, yoga: { name: 'Yoga', createdAt: 'then' } }]);
  await renameCustomSubcategory('u1', 'Others', { name: 'gym', createdAt: 'then' }, 'GYM');
  expect(mockChanges.pop()[1]).toEqual({ gym: { name: 'GYM', createdAt: 'then' } });
  await renameCustomSubcategory('u1', 'Others', { name: 'A/C', createdAt: 'then' }, 'Fan');
  expect(mockChanges.pop()[1]).toEqual({ 'a-slash-c': null, fan: { name: 'Fan', createdAt: 'then' } });
});
