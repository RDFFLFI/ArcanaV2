import { api } from "../../api";

// TODO: confirm the preview endpoint with the backend. Only the finalize
// endpoint (/sales-transaction/import) has been provided so far.
const BEGINNING_BALANCE_PREVIEW_URL = "/sales-transaction/import/preview";

const importApi = api
  .enhanceEndpoints({
    addTagTypes: ["Sales Transaction"],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      // Body: [{ customerCode: string, quantity: number }]
      // Returns the rows enriched with branch, territory, TDO, item and price.
      previewBeginningBalanceImport: builder.mutation({
        query: (body) => ({
          url: BEGINNING_BALANCE_PREVIEW_URL,
          method: "POST",
          body,
        }),
        transformResponse: (response) => response.value,
      }),

      // Body: [{ customerCode: string, quantity: number }]
      importBeginningBalance: builder.mutation({
        query: (body) => ({
          url: "/sales-transaction/import",
          method: "POST",
          body,
        }),
        invalidatesTags: ["Sales Transaction"],
      }),
    }),
  });

export const {
  usePreviewBeginningBalanceImportMutation,
  useImportBeginningBalanceMutation,
} = importApi;
