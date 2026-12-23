const TOKEN_KEY = 'approveit_token';
let memoryFallback: string | null = null;

export function getToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return memoryFallback;
  }
}

export function setToken(token: string): void {
  memoryFallback = token;
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Fallback already stored in memory
  }
}

export function clearToken(): void {
  memoryFallback = null;
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Fallback already cleared
  }
}
