import React, { createContext, useContext, useState, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  updateProfile
} from 'firebase/auth';
import { auth } from '../firebase/config';
import { forgetSaved } from '../firebase/savedCopy';
import { forgetBackup } from '../firebase/standby';
import useBackup from '../hooks/useBackup';
import useSendWaiting from '../hooks/useSendWaiting';
import { resetTransactions, showLastSeenMonth } from '../store/transactionSlice';
import { resetTodos, cleanupSubscription } from '../store/todoSlice';

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const dispatch = useDispatch();
  useSendWaiting(currentUser?.uid);
  useBackup(currentUser?.uid);

  function signup(email, password) {
    return createUserWithEmailAndPassword(auth, email, password);
  }

  function login(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
  }

  function logout() {
    return signOut(auth);
  }

  function resetPassword(email) {
    return sendPasswordResetEmail(auth, email);
  }

  function updateUserProfile(profile) {
    return updateProfile(auth.currentUser, profile);
  }

  useEffect(() => {
    let timer;
    const show = (user) => {
      setCurrentUser(user);
      setLoading(false);
    };
    let first = true;
    let shownUid = null;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      clearTimeout(timer);
      // Drawing the first screen keeps a phone busy for half a second. These few milliseconds let the database
      // connection (firebase/config.js) go out before that, so that the expenses are on their way meanwhile.
      if (first && user) timer = setTimeout(() => show(user), 10);
      else show(user);
      first = false;
      // Also when another account logs in without a logout in between.
      if (!user || (shownUid && shownUid !== user.uid)) {
        // Clear any previously-loaded user's data so it can't linger on
        // screen (or be briefly shown) if another account logs in next
        // within the same session, before that account's own data loads.
        forgetSaved();
        forgetBackup();
        dispatch(resetTransactions());
        dispatch(cleanupSubscription());
        dispatch(resetTodos());
      }
      shownUid = user?.uid;
      // Before Home is drawn, so that it starts with these expenses and not with an empty month.
      if (user) dispatch(showLastSeenMonth(user.uid));
    });

    return () => { clearTimeout(timer); unsubscribe(); };
  }, [dispatch]);

  const value = {
    currentUser,
    signup,
    login,
    logout,
    resetPassword,
    updateUserProfile
  };

  return (
    <AuthContext.Provider value={value}>
      {loading ? <div className="app-start" role="status" aria-label="Loading" /> : children}
    </AuthContext.Provider>
  );
} 