import { addData, updateData, subscribeToData } from './database';
import { moveToTrash } from './trash';
import { removeUndefined } from '../utils/cleanObject';

export const addTodoToDB = (uid, todo) =>
  addData(`users/${uid}/todos`, removeUndefined(todo));

export const updateTodoInDB = (uid, id, todo) =>
  updateData(`users/${uid}/todos/${id}`, removeUndefined(todo));

export const deleteTodoFromDB = (uid, id) =>
  moveToTrash(uid, `todos/${id}`);

export const subscribeToTodos = (uid, callback) =>
  subscribeToData(`users/${uid}/todos`, callback);
