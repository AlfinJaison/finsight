import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import {
  conversationCleared,
  messageAdded,
  selectHistoryForApi,
  selectMessages,
} from '../features/assistant/assistantSlice.js';
import { useAskAssistantMutation, useGetAiStatusQuery } from '../services/api.js';
import { getErrorMessage } from '../utils/format.js';

const SUGGESTIONS = [
  'How much did I spend on dining in the last 30 days?',
  "What's my balance?",
  'What does an international ATM withdrawal cost?',
  'My card was stolen. What should I do?',
  'How long do I have to dispute a transaction?',
  'Who were my top merchants this month?',
];

function Sources({ sources }) {
  if (!sources?.length) return null;
  return (
    <details className="sources">
      <summary>{sources.length} source{sources.length > 1 ? 's' : ''}</summary>
      <ol>
        {sources.map((s) => (
          <li key={s.ref}>
            <div className="sources__title">
              [{s.ref}] {s.heading ?? s.title}
              <span className="muted"> · relevance {Math.round(s.score * 100)}%</span>
            </div>
            <p className="sources__snippet">{s.snippet}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}

function MessageMeta({ meta }) {
  if (!meta) return null;
  const redacted = Object.entries(meta.redactions ?? {});
  return (
    <div className="message__meta">
      {meta.usedAccountData && <span className="badge badge--info">Used your account data</span>}
      {redacted.length > 0 && (
        <span className="badge badge--warn" title="Removed before processing">
          Redacted: {redacted.map(([type, n]) => `${n} ${type.toLowerCase().replace('_', ' ')}`).join(', ')}
        </span>
      )}
      <span className="muted small">
        {meta.provider}/{meta.model} · {meta.latencyMs} ms
      </span>
    </div>
  );
}

export default function AssistantPage() {
  const dispatch = useDispatch();
  const store = useStore();
  const messages = useSelector(selectMessages);
  const status = useGetAiStatusQuery();
  const [ask, { isLoading }] = useAskAssistantMutation();
  const [question, setQuestion] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isLoading]);

  async function send(text) {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    // Read history *before* adding the new question.
    const history = selectHistoryForApi(store.getState());
    dispatch(messageAdded({ role: 'user', content: trimmed }));
    setQuestion('');

    try {
      const result = await ask({ question: trimmed, history }).unwrap();
      dispatch(messageAdded({ role: 'assistant', content: result.answer, meta: result }));
    } catch (err) {
      dispatch(messageAdded({ role: 'error', content: getErrorMessage(err) }));
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send(question);
    }
  }

  return (
    <div className="page page--chat">
      <header className="page__header">
        <div>
          <h1>AI Assistant</h1>
          <p className="muted">
            Answers come from FinSight policies (with citations) and, for personal questions, your own account data.
          </p>
        </div>
        <div className="chat-status">
          {status.data && (
            <span className="badge">
              {status.data.provider} · {status.data.chatModel} · {status.data.knowledgeBase.chunks} chunks indexed
            </span>
          )}
          {messages.length > 0 && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => dispatch(conversationCleared())}>
              New chat
            </button>
          )}
        </div>
      </header>

      <section className="chat card">
        <div className="chat__messages" aria-live="polite">
          {messages.length === 0 && (
            <div className="chat__welcome">
              <p>Try one of these:</p>
              <div className="quick-picks">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" className="chip chip--button" onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <article key={m.id} className={`message message--${m.role}`}>
              <div className="message__bubble">{m.content}</div>
              {m.role === 'assistant' && (
                <>
                  <Sources sources={m.meta?.sources} />
                  <MessageMeta meta={m.meta} />
                </>
              )}
            </article>
          ))}

          {isLoading && (
            <article className="message message--assistant">
              <div className="message__bubble message__bubble--typing" aria-label="Assistant is typing">
                <span /> <span /> <span />
              </div>
            </article>
          )}
          <div ref={endRef} />
        </div>

        <form
          className="chat__composer"
          onSubmit={(event) => {
            event.preventDefault();
            send(question);
          }}
        >
          <textarea
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about fees, limits, cards or your spending…"
            rows={2}
            maxLength={1000}
            aria-label="Your question"
          />
          <button type="submit" className="btn btn--primary" disabled={isLoading || !question.trim()}>
            Send
          </button>
        </form>
        <p className="chat__disclaimer muted small">
          Personal details such as card and account numbers are removed before processing. Conversations are audited.
        </p>
      </section>
    </div>
  );
}
