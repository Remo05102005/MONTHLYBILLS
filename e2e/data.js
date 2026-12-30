// Test accounts and their data, in the pretend database on this computer only.
const { randomUUID } = require('crypto');
const { format, subDays } = require('date-fns');

const send = async (url, method, body) => {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`);
  return response.json();
};

exports.newAccount = async () => {
  const email = `${randomUUID()}@example.com`;
  const password = 'secret-123';
  const { localId } = await send('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=none', 'POST', { email, password });
  return { uid: localId, email, password };
};

/** Fourteen months of expenses, income, weights and to-dos, and the budget and bills that older accounts still hold. */
exports.fill = async (uid) => {
  const now = new Date();
  const kinds = [['Vegetables'], ['Petrol', 'Bike'], ['Bills', 'Electricity'], ['Others', 'Gift'], ['Milk']];
  const transactions = {};
  const weights = {};
  for (let i = 0; i < 420; i += 3) {
    const day = subDays(now, i);
    const [category, subCategory] = kinds[(i / 3) % kinds.length];
    const month = (transactions[format(day, 'MM_yyyy')] ||= {});
    month[`e${i}`] = { type: 'expense', category, amount: 100 + i, date: day.toISOString(), ...(subCategory && { subCategory }), ...(i % 2 && { description: 'With a note' }) };
    if (i % 30 === 0) month[`s${i}`] = { type: 'income', category: 'Salary', amount: 50000, date: day.toISOString() };
    weights[`w${i}`] = { weight: 70 + (i % 9) / 2, date: day.toISOString() };
  }
  const todo = (title, extra) => ({ title, description: '', category: 'personal', priority: 'medium', completed: false, createdAt: now.toISOString(), ...extra });
  await send(`http://127.0.0.1:9000/users/${uid}.json?ns=demo-checks-default-rtdb`, 'PUT', {
    displayName: 'Test Person',
    transactions,
    weights,
    settings: { height: 172, targetWeight: 68, startWeight: 75, gender: 'male', startDate: subDays(now, 90).toISOString() },
    todos: {
      a: todo('Open one'),
      b: todo('Late one', { dueDate: subDays(now, 2).toISOString() }),
      c: todo('Done one', { completed: true }),
    },
    plan: {
      budgets: { total: 20000, categories: { Vegetables: 2000 } },
      bills: { rent: { name: 'Rent', amount: 8000, dueDay: 31 }, phone: { name: 'Phone', amount: 300, dueDay: 1 } },
    },
  });
};

/** Past chats with the assistant, as the app stores them. */
exports.addChats = async (uid, { chats, messages }) => {
  const sessions = {};
  for (let i = 1; i <= chats; i += 1) {
    const conversations = {};
    for (let n = 1; n <= messages; n += 1) conversations[n] = { conversationNumber: n, query: `Question ${n}`, response: `Answer ${n}` };
    const time = new Date(Date.UTC(2026, 0, i)).toISOString();
    sessions[`-Oa${String(i).padStart(4, '0')}`] = { sessionNumber: i, title: `Old chat ${i}`, conversationCount: messages, createdAt: time, updatedAt: time, conversations };
  }
  await send(`http://127.0.0.1:9000/users/${uid}/sessions.json?ns=demo-checks-default-rtdb`, 'PUT', sessions);
};

/** What the database has at a path of this account. */
exports.stored = async (uid, path) => {
  const response = await fetch(`http://127.0.0.1:9000/users/${uid}/${path}.json?ns=demo-checks-default-rtdb`, { headers: { Authorization: 'Bearer owner' } });
  return response.json();
};

/** Something changes in the database without the app, as from another phone. */
exports.change = (uid, path, value) => send(`http://127.0.0.1:9000/users/${uid}/${path}.json?ns=demo-checks-default-rtdb`, 'PUT', value);

exports.removeAccount = (localId) => send('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-checks/accounts:delete', 'POST', { localId });
