import { describe, expect, it } from 'vitest';
import reducer, {
  SESSION_STORAGE_KEY,
  credentialsReceived,
  isTokenExpired,
  loadSession,
  loggedOut,
  selectIsAdmin,
} from './authSlice.js';
import { setupStore } from '../../app/store.js';

/** Build an unsigned JWT-shaped token with the given expiry (seconds since epoch). */
const fakeToken = (exp) => `h.${btoa(JSON.stringify({ exp })).replace(/=+$/, '')}.s`;
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;

describe('authSlice', () => {
  const user = { id: 'u1', fullName: 'Alice', role: 'admin' };

  it('stores credentials and clears them on logout', () => {
    const state = reducer(undefined, credentialsReceived({ token: 't', user }));
    expect(state).toEqual({ token: 't', user });
    expect(reducer(state, loggedOut())).toEqual({ token: null, user: null });
  });

  it('detects expired and malformed tokens', () => {
    expect(isTokenExpired(fakeToken(inOneHour()))).toBe(false);
    expect(isTokenExpired(fakeToken(1))).toBe(true);
    expect(isTokenExpired('garbage')).toBe(true);
  });

  it('ignores stored sessions with expired tokens', () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ token: fakeToken(1), user }));
    expect(loadSession()).toEqual({ token: null, user: null });

    const valid = { token: fakeToken(inOneHour()), user };
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(valid));
    expect(loadSession()).toEqual(valid);
  });

  it('persists the session on login and removes it on logout (listener middleware)', () => {
    const store = setupStore({ auth: { token: null, user: null } });
    store.dispatch(credentialsReceived({ token: 'abc', user }));
    expect(JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY)).token).toBe('abc');
    expect(selectIsAdmin(store.getState())).toBe(true);

    store.dispatch(loggedOut());
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });
});
