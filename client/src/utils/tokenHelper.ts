const TOKEN_KEY = 'approveit_token';

let authToken: string | null = null;

try {
  const storedToken = sessionStorage.getItem(TOKEN_KEY);
  if (storedToken) {
    const parsedToken: unknown = JSON.parse(storedToken);
    authToken = typeof parsedToken === 'string' ? parsedToken : null;
  }
} catch {
  authToken = null;
}

export function getToken(): string | null {
  return authToken;
}

export function setToken(token: string): void {
  authToken = token;
  try {
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token));
  } catch {
    // Keep the in-memory token when storage is unavailable.
  }
}

export function clearToken(): void {
  authToken = null;
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Clearing in-memory state is sufficient when storage is unavailable.
  }
}
