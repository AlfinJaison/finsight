import { createSlice, nanoid } from '@reduxjs/toolkit';

/**
 * Chat transcript. Kept in Redux (not component state) so the conversation
 * survives navigating away from the assistant page.
 */
const assistantSlice = createSlice({
  name: 'assistant',
  initialState: { messages: [] },
  reducers: {
    messageAdded: {
      reducer(state, action) {
        state.messages.push(action.payload);
      },
      prepare({ role, content, meta = null }) {
        return { payload: { id: nanoid(), role, content, meta, createdAt: new Date().toISOString() } };
      },
    },
    conversationCleared(state) {
      state.messages = [];
    },
  },
});

export const { messageAdded, conversationCleared } = assistantSlice.actions;
export default assistantSlice.reducer;

export const selectMessages = (state) => state.assistant.messages;

/** Last N user/assistant turns in the shape the AI service expects. */
export const selectHistoryForApi = (state, maxTurns = 6) =>
  state.assistant.messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-maxTurns)
    .map(({ role, content }) => ({ role, content }));
