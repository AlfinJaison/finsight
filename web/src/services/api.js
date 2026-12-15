import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { loggedOut } from '../features/auth/authSlice.js';

/** Drop undefined/empty params so they are not sent as "undefined". */
const cleanParams = (params) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));

const rawBaseQuery = fetchBaseQuery({
  baseUrl: '/',
  prepareHeaders: (headers, { getState }) => {
    const { token } = getState().auth;
    if (token) headers.set('authorization', `Bearer ${token}`);
    return headers;
  },
});

/** Any 401 (expired/invalid token) logs the user out. */
const baseQueryWithAuth = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);
  if (result.error?.status === 401 && api.endpoint !== 'login') {
    api.dispatch(loggedOut());
  }
  return result;
};

/**
 * Single RTK Query API slice for both backend services. Tags keep the UI in
 * sync: a transfer invalidates balances, transactions and insights.
 */
export const api = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithAuth,
  tagTypes: ['Account', 'Transactions', 'Transfers', 'Insights', 'Documents'],
  endpoints: (build) => ({
    // ---- Auth ----
    login: build.mutation({
      query: (credentials) => ({ url: 'api/auth/login', method: 'POST', body: credentials }),
    }),
    register: build.mutation({
      query: (body) => ({ url: 'api/auth/register', method: 'POST', body }),
    }),

    // ---- Accounts ----
    getAccounts: build.query({
      query: () => 'api/accounts',
      transformResponse: (response) => response.items,
      providesTags: ['Account'],
    }),
    getAccount: build.query({
      query: (accountId) => `api/accounts/${accountId}`,
      providesTags: ['Account'],
    }),
    getTransactions: build.query({
      query: ({ accountId, ...params }) => ({
        url: `api/accounts/${accountId}/transactions`,
        params: cleanParams(params),
      }),
      providesTags: ['Transactions'],
    }),
    getCategories: build.query({
      query: (accountId) => `api/accounts/${accountId}/categories`,
      transformResponse: (response) => response.items,
      providesTags: ['Transactions'],
    }),

    // ---- Insights ----
    getSummary: build.query({
      query: (days = 30) => ({ url: 'api/insights/summary', params: { days } }),
      providesTags: ['Insights'],
    }),

    // ---- Transfers ----
    getTransfers: build.query({
      query: (limit = 10) => ({ url: 'api/transfers', params: { limit } }),
      transformResponse: (response) => response.items,
      providesTags: ['Transfers'],
    }),
    createTransfer: build.mutation({
      query: ({ idempotencyKey, ...body }) => ({
        url: 'api/transfers',
        method: 'POST',
        body,
        headers: { 'Idempotency-Key': idempotencyKey },
      }),
      invalidatesTags: ['Account', 'Transactions', 'Transfers', 'Insights'],
    }),

    // ---- AI assistant ----
    getAiStatus: build.query({
      query: () => 'ai/status',
      providesTags: ['Documents'],
    }),
    askAssistant: build.mutation({
      query: (body) => ({ url: 'ai/chat', method: 'POST', body }),
    }),
    getDocuments: build.query({
      query: () => 'ai/documents',
      transformResponse: (response) => response.items,
      providesTags: ['Documents'],
    }),
    createDocument: build.mutation({
      query: (body) => ({ url: 'ai/documents', method: 'POST', body }),
      invalidatesTags: ['Documents'],
    }),
    deleteDocument: build.mutation({
      query: (id) => ({ url: `ai/documents/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Documents'],
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useGetAccountsQuery,
  useGetAccountQuery,
  useGetTransactionsQuery,
  useGetCategoriesQuery,
  useGetSummaryQuery,
  useGetTransfersQuery,
  useCreateTransferMutation,
  useGetAiStatusQuery,
  useAskAssistantMutation,
  useGetDocumentsQuery,
  useCreateDocumentMutation,
  useDeleteDocumentMutation,
} = api;
