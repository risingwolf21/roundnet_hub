import '@tanstack/react-query';

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      suppressErrorToast?: boolean;
    };
    queryMeta: {
      /** The screen shows its own error state (ListError) for this query. */
      suppressErrorToast?: boolean;
    };
  }
}
