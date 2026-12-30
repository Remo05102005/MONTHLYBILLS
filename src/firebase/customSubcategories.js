import { getData } from './database';
import { isAnyWaiting, lastSeen, learn, saveSafely } from './outbox';
import { withShortLimit } from '../utils/withTimeLimit';
import { ref, update } from 'firebase/database';
import { realtimeDb } from './config';

// Firebase Realtime Database keys can't contain '.', '#', '$', '[', ']', and
// '/' is a path separator (it would silently create an extra nesting level).
// Derive a safe, case-insensitive key from the display name so two entries
// differing only by whitespace/casing/punctuation (e.g. "Milk" vs "milk",
// or "Food/Drink") can't end up as separate, effectively-duplicate entries.
// Each disallowed character maps to a distinct token so different inputs never
// collapse onto the same key (e.g. "A.B" and "A#B" must stay distinct).
const FORBIDDEN_KEY_CHARS = {
  '.': '-dot-',
  '#': '-hash-',
  '$': '-dollar-',
  '/': '-slash-',
  '[': '-lb-',
  ']': '-rb-',
};

const sanitizeSubcategoryKey = (subcategory) => {
  return subcategory
    .trim()
    .toLowerCase()
    .replace(/[.#$/[\]]/g, (ch) => FORBIDDEN_KEY_CHARS[ch]);
};

/** Changes some names of a category in one step. Without internet it is kept on the phone, and the form goes on. */
const change = async (uid, category, key, to, oldKeys = []) => {
  const list = `customSubcategories/${category}`;
  const also = Object.fromEntries(oldKeys.filter((old) => old !== key).map((old) => [`${list}/${old}`, null]));
  const changes = { [`${list}/${key}`]: to, ...also };
  const work = saveSafely(uid, `${list}/${key}`, { to, also }, () => update(ref(realtimeDb, `users/${uid}`), changes));
  try {
    await withShortLimit(work, 8);
  } catch (error) {
    if (!error.timedOut || !isAnyWaiting(uid)) throw error;
    work.catch((refused) => console.error('A subcategory was not saved:', refused));
  }
};

// Where a name is saved: the first is used now, the second was used by old versions of the app.
// A name with other signs in it was never saved the old way.
const keysOf = (name) => [...new Set([sanitizeSubcategoryKey(name), name.trim()])].filter((key) => key && !/[.#$/[\]]/.test(key));

const readCategory = async (uid, category) => {
  const list = `customSubcategories/${category}`;
  try {
    return learn(uid, list, await withShortLimit(getData(`users/${uid}/${list}`), 5));
  } catch (error) {
    const last = lastSeen(uid, list);
    if (!last) throw error;
    return last.value;
  }
};

// Save a custom subcategory for a user
export const saveCustomSubcategory = async (uid, category, subcategory) => {
  try {
    const key = sanitizeSubcategoryKey(subcategory);
    await change(uid, category, key, {
      name: subcategory.trim(),
      createdAt: new Date().toISOString()
    });
    return true;
  } catch (error) {
    console.error('Error saving custom subcategory:', error);
    throw error;
  }
};

// Get custom subcategories for a specific category
export const getCustomSubcategories = async (uid, category) => {
  try {
    const data = await readCategory(uid, category);
    if (data) {
      // The subcategory names are the keys at this level (e.g., "Banana", "Mango")
      const subcategoryNames = Object.keys(data);
      
      // For each subcategory name, get the latest record to extract the name and createdAt
      const processedSubcategories = await Promise.all(
        subcategoryNames.map(async (subcatName) => {
          const subcatData = data[subcatName];
          
          // If it's already a simple object with name and createdAt
          if (typeof subcatData === 'object' && subcatData.name) {
            return {
              name: subcatData.name,
              createdAt: subcatData.createdAt || new Date().toISOString()
            };
          }
          // If it's an object with auto-generated keys, get the latest one
          else if (typeof subcatData === 'object') {
            const records = Object.values(subcatData);
            if (records.length > 0) {
              // Sort by createdAt and get the latest
              const latestRecord = records
                .filter(record => record && record.name)
                .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
              
              if (latestRecord) {
                return {
                  name: latestRecord.name,
                  createdAt: latestRecord.createdAt
                };
              }
            }
          }
          
          // Fallback
          return {
            name: subcatName,
            createdAt: new Date().toISOString()
          };
        })
      );
      
      // Sort by creation date
      return processedSubcategories.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    }
    return [];
  } catch (error) {
    console.error('Error getting custom subcategories:', error);
    throw error;
  }
};

// Get all custom subcategories for a user
export const getAllCustomSubcategories = async (uid) => {
  try {
    const path = `users/${uid}/customSubcategories`;
    const data = await getData(path);
    return data || {};
  } catch (error) {
    console.error('Error getting all custom subcategories:', error);
    throw error;
  }
};

// Delete a custom subcategory
export const deleteCustomSubcategory = async (uid, category, subcategory) => {
  try {
    const [key, ...oldKeys] = keysOf(subcategory);
    if (!key) throw new Error('No subcategory to delete');
    await change(uid, category, key, null, oldKeys);
    return true;
  } catch (error) {
    console.error('Error deleting custom subcategory:', error);
    throw error;
  }
};

/**
 * Rename in one step, so that a lost connection cannot leave the old name deleted and the new one not saved.
 * Expenses keep the name that they were saved with.
 */
export const renameCustomSubcategory = async (uid, category, { name: oldName, createdAt }, newName) => {
  await change(
    uid,
    category,
    sanitizeSubcategoryKey(newName),
    { name: newName.trim(), createdAt: createdAt || new Date().toISOString() },
    keysOf(oldName)
  );
};

// Check if a subcategory already exists (custom or default)
export const checkSubcategoryExists = async (uid, category, subcategory) => {
  try {
    // Normalize the subcategory name for comparison (trim and lowercase)
    const normalizedSubcategory = subcategory.trim().toLowerCase();
    
    // Check custom subcategories
    const customSubcategories = await getCustomSubcategories(uid, category);
    const customExists = customSubcategories.some(sc => sc.name.trim().toLowerCase() === normalizedSubcategory);
    
    // Check default subcategories (hardcoded in the app)
    const defaultSubcategories = {
      Milk: [],
      Vegetables: [],
      Fruits: [],
      Groceries: [],
      Chicken: [],
      Eggs: [],
      Petrol: ['Bike', 'Scooty', 'Car'],
      Bills: [
        'Phone Bill',
        'Electricity',
        'Toll Gate',
        'Rent',
        'Gas',
        'Cable',
        'Wife',
        'Children',
        'Medical',
        'Fees',
      ],
      Others: [],
    };
    
    const defaultExists = defaultSubcategories[category] && 
      defaultSubcategories[category].some(defaultSub => defaultSub.trim().toLowerCase() === normalizedSubcategory);
    
    return customExists || defaultExists;
  } catch (error) {
    console.error('Error checking subcategory existence:', error);
    throw error;
  }
};
