'use client';
import { sessionFetch } from '@/lib/portal-session';

import * as React from 'react';
import { getApiBaseUrl, getAuthHeaders } from '@/services/portalService';

export function PrivateDocumentPreview({
  reference,
  compact = false,
}: {
  reference?: string;
  compact?: boolean;
}) {
  const [preview, setPreview] = React.useState<{
    url: string;
    image: boolean;
  } | null>(null);
  const [failed, setFailed] = React.useState(false);
  const valid =
    !!reference &&
    /^\/api\/v1\/student\/(?:documents\/[0-9a-f-]{36}|profile\/avatar)$/i.test(
      reference
    );
  React.useEffect(() => {
    // Invalidate the previous private object URL before fetching a different document.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview(null);
    setFailed(false);
    if (!valid || !reference) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    sessionFetch(
      getApiBaseUrl().replace(/\/$/, '') + reference.slice('/api/v1'.length),
      {
        headers: { ...getAuthHeaders(), Accept: 'image/*, application/pdf' },
        cache: 'no-store',
        signal: controller.signal,
      }
    )
      .then(async (response) => {
        if (!response.ok) throw new Error('Preview unavailable');
        const blob = await response.blob();
        const image = /^image\/(jpeg|png|webp|gif)$/i.test(blob.type);
        if (!image && blob.type !== 'application/pdf')
          throw new Error('Unsupported preview');
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setPreview({ url: objectUrl, image });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [reference, valid]);
  if (!valid) return null;
  if (!preview)
    return (
      <span className="text-muted-foreground text-xs">
        {failed ? 'Preview unavailable' : 'Loading preview...'}
      </span>
    );
  return (
    <div className={compact ? 'size-full' : 'space-y-2 rounded-xl border p-2'}>
      {preview.image && (
        <img
          src={preview.url}
          alt={compact ? 'Student profile photo' : 'Uploaded document preview'}
          className={
            compact
              ? 'size-full rounded-2xl object-cover'
              : 'max-h-48 max-w-full rounded-lg object-contain'
          }
        />
      )}
      {!compact && (
        <a
          href={preview.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block text-xs font-semibold text-[#167997] underline"
        >
          View uploaded document
        </a>
      )}
    </div>
  );
}
