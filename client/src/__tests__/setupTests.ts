import '@testing-library/jest-dom';
import { TextEncoder, TextDecoder } from 'util';

if (!global.TextEncoder) {
  global.TextEncoder = TextEncoder;
}
if (!global.TextDecoder) {
  global.TextDecoder = TextDecoder as typeof global.TextDecoder;
}

if (typeof global.Headers === 'undefined') {
  global.Headers = class Headers {
    private map = new Map<string, string>();
    constructor(init?: Record<string, string>) {
      if (init) {
        Object.entries(init).forEach(([k, v]) => this.set(k, v));
      }
    }
    set(key: string, value: string) {
      this.map.set(key.toLowerCase(), value);
    }
    get(key: string) {
      return this.map.get(key.toLowerCase()) ?? null;
    }
    has(key: string) {
      return this.map.has(key.toLowerCase());
    }
    forEach(cb: (value: string, key: string) => void) {
      this.map.forEach((v, k) => cb(v, k));
    }
  } as unknown as typeof Headers;
}

if (typeof global.Request === 'undefined') {
  global.Request = class Request {
    url: string;
    method: string;
    headers: Headers;
    body?: string;
    constructor(input: string | URL, init: RequestInit = {}) {
      this.url = typeof input === 'string' ? input : input.toString();
      this.method = init.method || 'GET';
      this.headers = new global.Headers(init.headers as Record<string, string>);
      this.body = typeof init.body === 'string' ? init.body : undefined;
    }
    clone() {
      return this;
    }
  } as unknown as typeof Request;
}

if (typeof global.Response === 'undefined') {
  global.Response = class Response {
    status: number;
    ok: boolean;
    headers: Headers;
    private bodyText: string;
    constructor(body?: string | null, init: ResponseInit = {}) {
      this.status = init.status ?? 200;
      this.ok = this.status >= 200 && this.status < 300;
      this.headers = new global.Headers(init.headers as Record<string, string>);
      this.bodyText = body ?? '';
    }
    async json() {
      return JSON.parse(this.bodyText);
    }
    async text() {
      return this.bodyText;
    }
    clone() {
      return new global.Response(this.bodyText, {
        status: this.status,
        headers: this.headers,
      });
    }
  } as unknown as typeof Response;
}

if (typeof global.fetch === 'undefined') {
  global.fetch = jest.fn() as unknown as typeof fetch;
}
