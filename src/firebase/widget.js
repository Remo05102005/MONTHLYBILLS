import { ref, get, set, remove } from 'firebase/database';
import { realtimeDb } from './config';
import { getCustomSubcategories } from './customSubcategories';
import { expenseCategories } from '../constants/categories';

// The phone widget adds expenses without signing in. It uses a token of its own:
//   widgetOwners/{token}      uid of the account that approved it (only that account can read it)
//   widgets/{token}           what the widget needs: the uid and the category names
//   users/{uid}/widgetTokens  the tokens this account approved, so they can be revoked
// The widget makes the token on the phone. The database rules (database.widget-rules.json)
// let a token create expenses in its owner's account, and nothing else.

const TOKEN = /^[a-f0-9]{40}$/;

export const isWidgetToken = (token) => TOKEN.test(token || '');

const loadWidgetConfig = async (uid) => {
  const categories = await Promise.all(
    Object.entries(expenseCategories).map(async ([name, predefined]) => {
      const custom = (await getCustomSubcategories(uid, name)).map((s) => s.name);
      // "Others" always needs a subcategory, as in the add form.
      const subs = [...(name === 'Others' ? ['Other'] : []), ...predefined, ...custom];
      return { name, subs: [...new Set(subs)].slice(0, 40) };
    })
  );
  return { uid, categories };
};

/**
 * With no internet Firebase neither answers nor fails: it waits. This ends the waiting for the person.
 * The work itself may still finish later, so say "no answer", never "done".
 */
export const withTimeLimit = (work, seconds = 20) => {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('No answer from the database in time'), { timedOut: true })), seconds * 1000);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
};

/** The connected widgets, newest first: [{ token, connectedAt }]. Never show the token. */
export const getWidgets = async (uid) => {
  const snapshot = await get(ref(realtimeDb, `users/${uid}/widgetTokens`));
  return Object.entries(snapshot.val() || {})
    .filter(([token]) => isWidgetToken(token))
    .map(([token, connectedAt]) => ({ token, connectedAt }))
    .sort((a, b) => String(b.connectedAt).localeCompare(String(a.connectedAt)));
};

const getWidgetTokens = async (uid) => (await getWidgets(uid)).map(({ token }) => token);

/** Whether the widget with this token already works for this account. */
export const isWidgetConnected = async (uid, token) => {
  const [tokens, config] = await Promise.all([getWidgetTokens(uid), get(ref(realtimeDb, `widgets/${token}`))]);
  return tokens.includes(token) && config.val()?.uid === uid;
};

export const connectWidget = async (uid, token) => {
  if (!isWidgetToken(token)) throw new Error('This widget link is not valid.');
  const config = await loadWidgetConfig(uid);
  // Listed under the account first, so a token can always be found and revoked.
  await set(ref(realtimeDb, `users/${uid}/widgetTokens/${token}`), new Date().toISOString());
  try {
    await set(ref(realtimeDb, `widgetOwners/${token}`), uid);
  } catch (error) {
    // Refused, so nothing is connected: do not leave it in the account's list.
    await remove(ref(realtimeDb, `users/${uid}/widgetTokens/${token}`)).catch(() => {});
    throw error;
  }
  await set(ref(realtimeDb, `widgets/${token}`), config);
};

export const revokeWidget = async (uid, token) => {
  // The rules refuse to show an owner record that does not exist: then there is nothing left to revoke.
  // Any other failure has to stop here. If the token left the list while it still works, nobody could revoke it.
  const owner = await get(ref(realtimeDb, `widgetOwners/${token}`)).catch((error) => {
    if (/permission/i.test(`${error.code} ${error.message}`)) return null;
    throw error;
  });
  if (owner && owner.exists()) {
    // The rules check the owner record, so the config goes before it.
    await remove(ref(realtimeDb, `widgets/${token}`));
    await remove(ref(realtimeDb, `widgetOwners/${token}`));
  }
  await remove(ref(realtimeDb, `users/${uid}/widgetTokens/${token}`));
};

export const revokeAllWidgets = async (uid) => {
  for (const token of await getWidgetTokens(uid)) await revokeWidget(uid, token);
};

/** Keep the category names in connected widgets up to date. Never throws. */
export const syncWidgets = async (uid) => {
  try {
    const tokens = await getWidgetTokens(uid);
    if (!tokens.length) return;
    const config = await loadWidgetConfig(uid);
    await Promise.all(tokens.map((token) => set(ref(realtimeDb, `widgets/${token}`), config)));
  } catch (error) {
    console.error('Error updating the phone widget:', error);
  }
};
