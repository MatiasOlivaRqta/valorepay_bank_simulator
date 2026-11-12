import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';

export type ReceivedWebhook = { headers: IncomingHttpHeaders; rawBody: string };

export class FakeWebhookServer {
  received: ReceivedWebhook[] = [];
  responseStatus = 200;
  private server: Server | null = null;

  start(): Promise<void> {
    this.server = createServer((incoming, outgoing) => {
      let rawBody = '';
      incoming.on('data', (chunk) => { rawBody += chunk; });
      incoming.on('end', () => {
        this.received.push({ headers: incoming.headers, rawBody });
        outgoing.statusCode = this.responseStatus;
        outgoing.end();
      });
    });
    return new Promise((resolve) => this.server?.listen(4599, '127.0.0.1', resolve));
  }

  stop(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.server) return resolve();
      this.server.close(() => resolve());
      this.server = null;
    });
  }

  isRunning(): boolean {
    return this.server !== null;
  }

  reset(): void {
    this.received = [];
    this.responseStatus = 200;
  }
}
