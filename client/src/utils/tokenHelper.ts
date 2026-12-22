let authToken: string | null = null;

export function getToken(): string | null {
  return authToken;
}

export function setToken(token: string): void {
  authToken = token;
}

export function clearToken(): void {
  authToken = null;
}
