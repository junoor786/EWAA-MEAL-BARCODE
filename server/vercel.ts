import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app';

const app = createApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const rawUrl = req.url || '/';
  const parsed = new URL(rawUrl, 'http://localhost');
  const forwardedPath = parsed.searchParams.get('__ewaa_path');
  if (forwardedPath !== null) {
    parsed.searchParams.delete('__ewaa_path');
    const cleanPath = forwardedPath.replace(/^\/+/, '');
    const qs = parsed.searchParams.toString();
    req.url = cleanPath ? `/api/${cleanPath}${qs ? `?${qs}` : ''}` : `/api${qs ? `?${qs}` : ''}`;
  }
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
