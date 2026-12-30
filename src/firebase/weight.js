import { addData, updateData, subscribeToData } from './database';
import { moveToTrash } from './trash';
import { removeUndefined } from '../utils/cleanObject';

export const addWeightToDB = (uid, weight) =>
  addData(`users/${uid}/weights`, removeUndefined(weight));

export const updateWeightInDB = (uid, id, weight) =>
  updateData(`users/${uid}/weights/${id}`, removeUndefined(weight));

export const deleteWeightFromDB = (uid, id) =>
  moveToTrash(uid, `weights/${id}`);

export const subscribeToWeights = (uid, callback) =>
  subscribeToData(`users/${uid}/weights`, callback);

// Height, gender, targetWeight, startWeight (kg), startDate and goalDate ('yyyy-MM-dd') share users/{uid}/settings.
export const subscribeToSettings = (uid, callback) =>
  subscribeToData(`users/${uid}/settings`, (data) => callback(data || {}));

// Pass only the fields that changed. null clears a field.
export const saveSettings = (uid, changes) =>
  updateData(`users/${uid}/settings`, removeUndefined(changes));

// Body measurements (cm): users/{uid}/measurements/{id} = { date, waist, chest, hips, arm, thigh, neck }
export const addMeasurementToDB = (uid, measurement) =>
  addData(`users/${uid}/measurements`, removeUndefined(measurement));

export const updateMeasurementInDB = (uid, id, measurement) =>
  updateData(`users/${uid}/measurements/${id}`, removeUndefined(measurement));

export const deleteMeasurementFromDB = (uid, id) =>
  moveToTrash(uid, `measurements/${id}`);

// Calls back with an array sorted by date ascending
export const subscribeToMeasurements = (uid, callback) =>
  subscribeToData(`users/${uid}/measurements`, (data) => {
    const list = data
      ? Object.entries(data).map(([id, m]) => ({ id, ...m }))
      : [];
    list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    callback(list);
  });

// Daily habit log: users/{uid}/daily/{yyyy-MM-dd} = { water, steps, sleep, workout }
export const saveDailyLog = (uid, date, data) =>
  updateData(`users/${uid}/daily/${date}`, removeUndefined(data));

// Calls back with an object keyed by 'yyyy-MM-dd'
export const subscribeToDaily = (uid, callback) =>
  subscribeToData(`users/${uid}/daily`, (data) => callback(data || {}));
