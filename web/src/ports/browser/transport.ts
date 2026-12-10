/** The production transport: `fetch` with FETCH_INIT, the body streamed (NET-6 counts its data). */
import type { HttpTransport, TransportAnswer } from '../transport';
import { FETCH_INIT, TransportError } from '../transport';

export const browserTransport: HttpTransport = {
  async send(request, signal): Promise<TransportAnswer> {
    let response: Response;
    try {
      response = await fetch(request.url, { ...FETCH_INIT, signal });
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      throw new TransportError(error instanceof Error ? error.message : String(error));
    }
    const headers = new Map<string, string>();
    // Only the headers that CORS lets the page read are listed here (NET-11, web).
    response.headers.forEach((value, name) => headers.set(name.toLowerCase(), value));
    return { status: response.status, headers, body: response.body };
  },
};
