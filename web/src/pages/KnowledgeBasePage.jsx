import { useState } from 'react';
import { useSelector } from 'react-redux';
import { selectIsAdmin } from '../features/auth/authSlice.js';
import {
  useCreateDocumentMutation,
  useDeleteDocumentMutation,
  useGetDocumentsQuery,
} from '../services/api.js';
import { formatDate, getErrorMessage } from '../utils/format.js';
import { useToast } from '../context/ToastContext.jsx';
import { EmptyState, ErrorMessage, Spinner } from '../components/Feedback.jsx';

const MAX_FILE_BYTES = 500_000;

function UploadForm() {
  const [form, setForm] = useState({ title: '', content: '', source: 'upload' });
  const [fileError, setFileError] = useState(null);
  const [createDocument, { isLoading, error }] = useCreateDocumentMutation();
  const { notify } = useToast();

  async function handleFile(event) {
    const file = event.target.files?.[0];
    setFileError(null);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setFileError('File is larger than 500 KB');
      return;
    }
    const content = await file.text();
    const heading = /^#\s+(.+)$/m.exec(content)?.[1];
    setForm({ title: heading ?? file.name.replace(/\.[^.]+$/, ''), content, source: file.name });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      const result = await createDocument(form).unwrap();
      notify(result.created ? `Indexed "${result.document.title}"` : 'This document is already indexed', result.created ? 'success' : 'info');
      setForm({ title: '', content: '', source: 'upload' });
      event.target.reset();
    } catch {
      // rendered below
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <h2 className="card__title">Add a document</h2>
      <label className="field">
        <span>Upload a Markdown or text file</span>
        <input type="file" accept=".md,.markdown,.txt,text/plain,text/markdown" onChange={handleFile} />
        {fileError && <small className="field__error">{fileError}</small>}
      </label>
      <label className="field">
        <span>Title</span>
        <input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required minLength={3} />
      </label>
      <label className="field">
        <span>Content (Markdown; ## headings become citation sections)</span>
        <textarea
          rows={8}
          value={form.content}
          onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
          required
          minLength={20}
        />
      </label>
      <ErrorMessage>{getErrorMessage(error)}</ErrorMessage>
      <button type="submit" className="btn btn--primary" disabled={isLoading}>
        {isLoading ? 'Indexing…' : 'Chunk, embed and index'}
      </button>
    </form>
  );
}

export default function KnowledgeBasePage() {
  const isAdmin = useSelector(selectIsAdmin);
  const documents = useGetDocumentsQuery();
  const [deleteDocument, deleteState] = useDeleteDocumentMutation();
  const { notify } = useToast();

  async function handleDelete(doc) {
    if (!window.confirm(`Remove "${doc.title}" from the knowledge base?`)) return;
    try {
      await deleteDocument(doc.id).unwrap();
      notify(`Removed "${doc.title}"`);
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    }
  }

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Knowledge base</h1>
          <p className="muted">
            Policy documents the assistant retrieves from. Each is split into chunks, embedded and stored in pgvector.
          </p>
        </div>
      </header>

      <section className={isAdmin ? 'grid grid--2' : undefined}>
        <div className="card">
          <h2 className="card__title">Indexed documents</h2>
          {documents.isLoading && <Spinner />}
          <ErrorMessage>{getErrorMessage(documents.error)}</ErrorMessage>
          {documents.data?.length === 0 && <EmptyState title="No documents yet" />}
          <ul className="doc-list">
            {documents.data?.map((doc) => (
              <li key={doc.id} className="doc-list__item">
                <div>
                  <div className="doc-list__title">{doc.title}</div>
                  <div className="muted small">
                    {doc.source} · {doc.chunks} chunks · {(doc.characters / 1000).toFixed(1)}k chars · {formatDate(doc.createdAt)}
                  </div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm btn--danger"
                    disabled={deleteState.isLoading}
                    onClick={() => handleDelete(doc)}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!isAdmin && <p className="muted small">Sign in as an admin (alice@finsight.dev) to add or remove documents.</p>}
        </div>

        {isAdmin && (
          <div className="card">
            <UploadForm />
          </div>
        )}
      </section>
    </div>
  );
}
