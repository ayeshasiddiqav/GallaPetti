// Where the sync server is. PURE (tested in tests/apiUrl.test.ts).
/**
 * "localhost" means "this device". If the app is opened from a phone on the same Wi-Fi
 * (e.g. http://192.168.1.5:5173), localhost would point at the PHONE, and the server would
 * look offline even though it is running. So we use the same computer the app came from.
 * A relative URL like "/api" is returned as it is (it already means "the app's own address").
 */
export function resolveApiUrl(raw: string, pageHost: string | undefined): string {
  try {
    const u = new URL(raw)
    const local = (h: string) => h === 'localhost' || h === '127.0.0.1' || h === '[::1]'
    if (local(u.hostname) && pageHost && !local(pageHost)) u.hostname = pageHost
    return u.toString().replace(/\/$/, '')
  } catch {
    return raw
  }
}
