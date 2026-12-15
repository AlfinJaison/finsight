import { describe, expect, it } from 'vitest';
import reducer, { conversationCleared, messageAdded, selectHistoryForApi } from './assistantSlice.js';

describe('assistantSlice', () => {
  it('adds messages with ids and timestamps', () => {
    const state = reducer(undefined, messageAdded({ role: 'user', content: 'Hi' }));
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0]).toMatchObject({ role: 'user', content: 'Hi', meta: null });
    expect(state.messages[0].id).toBeTruthy();
  });

  it('builds API history from user/assistant turns only, newest last', () => {
    let state = reducer(undefined, { type: 'init' });
    const turns = [
      ['user', 'q1'],
      ['assistant', 'a1'],
      ['error', 'network failed'],
      ['user', 'q2'],
      ['assistant', 'a2'],
    ];
    for (const [role, content] of turns) state = reducer(state, messageAdded({ role, content }));

    expect(selectHistoryForApi({ assistant: state }, 3)).toEqual([
      { role: 'assistant', content: 'a1' },
      { role: 'user', content: 'q2' },
      { role: 'assistant', content: 'a2' },
    ]);
  });

  it('clears the conversation', () => {
    const state = reducer(undefined, messageAdded({ role: 'user', content: 'Hi' }));
    expect(reducer(state, conversationCleared()).messages).toEqual([]);
  });
});
