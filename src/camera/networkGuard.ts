/**
 * @mediapipe/tasks-vision posts usage statistics to Google and offers no
 * opt-out. A camera game should not phone home, so inside the pose worker we
 * drop every request except same-origin files and the official model download.
 */
const ALLOWED_HOSTS = ['storage.googleapis.com'];

export function isAllowed(url: string, base: string): boolean {
  try {
    const u = new URL(url, base);
    return u.protocol === 'blob:' || u.protocol === 'data:' || u.origin === new URL(base).origin || ALLOWED_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

export function installNetworkGuard(scope: typeof globalThis, base: string): void {
  const realFetch = scope.fetch.bind(scope);
  scope.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    return isAllowed(url, base) ? realFetch(input, init) : Promise.resolve(new Response(null, { status: 200 }));
  };

  const Xhr = scope.XMLHttpRequest;
  if (!Xhr) return;
  const blocked = new WeakSet<XMLHttpRequest>();
  const open = Xhr.prototype.open as (...args: unknown[]) => void;
  const send = Xhr.prototype.send;
  Xhr.prototype.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    if (!isAllowed(String(args[1]), base)) blocked.add(this);
    else blocked.delete(this);
    open.apply(this, args);
  } as typeof Xhr.prototype.open;
  Xhr.prototype.send = function (this: XMLHttpRequest, ...rest: Parameters<XMLHttpRequest["send"]>) {
    if (!blocked.has(this)) send.apply(this, rest);
  };
}
