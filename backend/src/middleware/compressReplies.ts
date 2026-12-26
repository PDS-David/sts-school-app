import compression from 'compression';

/**
 * Compresses replies (Brotli or gzip, as the client accepts) to save mobile data.
 * Small replies and formats that are already compressed are sent unchanged.
 */
export const compressReplies = compression();
