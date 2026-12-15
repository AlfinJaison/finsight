import { createSlice } from '@reduxjs/toolkit';

export const SESSION_STORAGE_KEY = 'finsight.session';

const emptySession = { token: null, user: null };

/** Read the `exp` claim without verifying (the server verifies; this only avoids using stale tokens). */
export function isTokenExpired(token, now = Date.now()) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return !payload.exp || payload.exp * 1000 <= now;
  } catch {
    return true;
  }
}

/**
 * Restore the session from sessionStorage (cleared when the tab closes).
 * Production note: an httpOnly, SameSite cookie is safer against XSS; sessionStorage
 * keeps this demo simple and stateless.
 */
export function loadSession(storage = globalThis.sessionStorage) {
  try {
    const session = JSON.parse(storage?.getItem(SESSION_STORAGE_KEY) ?? 'null');
    if (!session?.token || isTokenExpired(session.token)) return emptySession;
    return session;
  } catch {
    return emptySession;
  }
}

const authSlice = createSlice({
  name: 'auth',
  initialState: emptySession,
  reducers: {
    credentialsReceived(state, action) {
      state.token = action.payload.token;
      state.user = action.payload.user;
    },
    loggedOut() {
      return emptySession;
    },
  },
});

export const { credentialsReceived, loggedOut } = authSlice.actions;
export default authSlice.reducer;

export const selectCurrentUser = (state) => state.auth.user;
export const selectIsAuthenticated = (state) => Boolean(state.auth.token);
export const selectIsAdmin = (state) => state.auth.user?.role === 'admin';
