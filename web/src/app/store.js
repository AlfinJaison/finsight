import { configureStore, createListenerMiddleware } from '@reduxjs/toolkit';
import authReducer, {
  SESSION_STORAGE_KEY,
  credentialsReceived,
  loadSession,
  loggedOut,
} from '../features/auth/authSlice.js';
import assistantReducer, { conversationCleared } from '../features/assistant/assistantSlice.js';
import { api } from '../services/api.js';

/**
 * Side effects of auth actions live in a listener, keeping reducers pure:
 * persist the session on login; wipe storage, cached data and chat on logout.
 */
function createAuthListener() {
  const listener = createListenerMiddleware();

  listener.startListening({
    actionCreator: credentialsReceived,
    effect: (action) => {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(action.payload));
    },
  });

  listener.startListening({
    actionCreator: loggedOut,
    effect: (_action, { dispatch }) => {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      dispatch(api.util.resetApiState());
      dispatch(conversationCleared());
    },
  });

  return listener;
}

export function setupStore(preloadedState) {
  return configureStore({
    reducer: {
      auth: authReducer,
      assistant: assistantReducer,
      [api.reducerPath]: api.reducer,
    },
    preloadedState: preloadedState ?? { auth: loadSession() },
    middleware: (getDefault) =>
      getDefault().prepend(createAuthListener().middleware).concat(api.middleware),
  });
}

export const store = setupStore();
