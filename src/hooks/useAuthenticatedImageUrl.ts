import { useEffect, useState } from 'react';
import { calibreClient } from '../services/calibre';

/**
 * Book.coverUrl is either a self-contained `data:` URI (mock fixtures) or a
 * server path that requires the same Basic Auth as everything else
 * (real Calibre Web — confirmed its /opds routes require auth, and cover
 * links live under the same authenticated origin). A plain `<img src>`
 * can't carry an Authorization header, so anything that isn't already a
 * `data:` URI is fetched through calibreClient and turned into an object
 * URL instead.
 */
export function useAuthenticatedImageUrl(rawUrl: string): string | undefined {
  const [url, setUrl] = useState<string | undefined>(
    rawUrl.startsWith('data:') ? rawUrl : undefined
  );

  useEffect(() => {
    if (rawUrl.startsWith('data:')) {
      setUrl(rawUrl);
      return;
    }
    if (!rawUrl) {
      setUrl(undefined);
      return;
    }

    let cancelled = false;
    let objectUrl: string | undefined;

    calibreClient
      .fetchAsset(rawUrl)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        // Cover fetch failing shouldn't break the card — BookCard just
        // renders without an image (browsers show alt text / broken-image
        // box, acceptable degradation).
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [rawUrl]);

  return url;
}
