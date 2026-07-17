import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';

type ByteRange = {
  start: number;
  end: number;
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Range',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Length, Content-Range',
  'Cross-Origin-Resource-Policy': 'cross-origin'
};

export class MediaServer {
  private server: http.Server | null = null;
  private port: number | null = null;
  private readonly files = new Map<string, string>();

  async start(): Promise<void> {
    if (this.server) {
      return;
    }

    this.server = http.createServer((request, response) => this.handleRequest(request, response));

    await new Promise<void>((resolve, reject) => {
      this.server?.once('error', reject);
      this.server?.listen(0, '127.0.0.1', () => {
        const address = this.server?.address();
        if (!address || typeof address === 'string') {
          reject(new Error('Unable to start media server'));
          return;
        }

        this.port = address.port;
        resolve();
      });
    });
  }

  close(): void {
    this.server?.close();
    this.server = null;
    this.port = null;
    this.files.clear();
  }

  registerFile(filePath: string): string {
    if (!this.port) {
      throw new Error('Media server has not started');
    }

    const id = createHash('sha256').update(filePath).digest('hex').slice(0, 24);
    this.files.set(id, filePath);
    const fileName = encodeURIComponent(path.basename(filePath));
    return `http://127.0.0.1:${this.port}/media/${id}/${fileName}`;
  }

  private handleRequest(request: http.IncomingMessage, response: http.ServerResponse): void {
    if (request.method === 'OPTIONS') {
      response.writeHead(204, CORS_HEADERS);
      response.end();
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, CORS_HEADERS);
      response.end();
      return;
    }

    const requestUrl = new URL(request.url ?? '/', 'http://127.0.0.1');
    const [, route, id] = requestUrl.pathname.split('/');
    const filePath = route === 'media' ? this.files.get(id) : undefined;

    if (!filePath) {
      response.writeHead(404, CORS_HEADERS);
      response.end();
      return;
    }

    let fileSize = 0;
    try {
      const stats = statSync(filePath);
      if (!stats.isFile()) {
        throw new Error('Not a file');
      }
      fileSize = stats.size;
    } catch {
      response.writeHead(404, CORS_HEADERS);
      response.end();
      return;
    }

    const range = parseRangeHeader(request.headers.range, fileSize);
    if (request.headers.range && !range) {
      response.writeHead(416, {
        ...CORS_HEADERS,
        'Content-Range': `bytes */${fileSize}`
      });
      response.end();
      return;
    }

    const start = range?.start ?? 0;
    const end = range?.end ?? Math.max(0, fileSize - 1);
    const statusCode = range ? 206 : 200;
    const contentLength = Math.max(0, end - start + 1);

    response.writeHead(statusCode, {
      ...CORS_HEADERS,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentTypeForFile(filePath),
      'Content-Length': contentLength,
      ...(range ? { 'Content-Range': `bytes ${start}-${end}/${fileSize}` } : {})
    });

    if (request.method === 'HEAD') {
      response.end();
      return;
    }

    createReadStream(filePath, { start, end })
      .on('error', () => {
        if (!response.headersSent) {
          response.writeHead(500, CORS_HEADERS);
        }
        response.end();
      })
      .pipe(response);
  }
}

export function contentTypeForFile(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();
  const types: Record<string, string> = {
    '.flac': 'audio/flac',
    '.m4a': 'audio/mp4',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
    '.wav': 'audio/wav'
  };

  return types[extension] ?? 'application/octet-stream';
}

export function parseRangeHeader(rangeHeader: string | string[] | undefined, fileSize: number): ByteRange | null {
  const header = Array.isArray(rangeHeader) ? rangeHeader[0] : rangeHeader;
  const match = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || fileSize <= 0) {
    return null;
  }

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) {
    return null;
  }

  if (!rawStart) {
    const suffixLength = Number(rawEnd);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return null;
    }
    return {
      start: Math.max(0, fileSize - suffixLength),
      end: fileSize - 1
    };
  }

  const start = Number(rawStart);
  const end = rawEnd ? Number(rawEnd) : fileSize - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= fileSize) {
    return null;
  }

  return {
    start,
    end: Math.min(end, fileSize - 1)
  };
}
