import { clearToken, getToken, setToken } from '../utils/tokenHelper';

describe('tokenHelper', () => {
  beforeEach(() => {
    sessionStorage.clear();
    clearToken();
  });

  it('stores, retrieves, and clears token in sessionStorage', () => {
    expect(getToken()).toBeNull();
    setToken('abc.123.xyz');
    expect(getToken()).toBe('abc.123.xyz');
    expect(JSON.parse(sessionStorage.getItem('approveit_token') || 'null')).toBe('abc.123.xyz');
    clearToken();
    expect(getToken()).toBeNull();
    expect(sessionStorage.getItem('approveit_token')).toBeNull();
  });

  it('rehydrates a token after the helper module is reloaded', async () => {
    setToken('persisted.token');
    jest.resetModules();
    const helper = await import('../utils/tokenHelper');
    expect(helper.getToken()).toBe('persisted.token');
  });

  it('ignores malformed and non-string stored values', async () => {
    sessionStorage.setItem('approveit_token', '{');
    jest.resetModules();
    const malformedHelper = await import('../utils/tokenHelper');
    expect(malformedHelper.getToken()).toBeNull();

    sessionStorage.setItem('approveit_token', JSON.stringify({ token: 'nope' }));
    jest.resetModules();
    const invalidHelper = await import('../utils/tokenHelper');
    expect(invalidHelper.getToken()).toBeNull();
  });

  it('keeps in-memory behavior when storage writes and clears fail', () => {
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });
    const removeItem = jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });

    expect(() => setToken('memory.token')).not.toThrow();
    expect(getToken()).toBe('memory.token');
    expect(() => clearToken()).not.toThrow();
    expect(getToken()).toBeNull();

    setItem.mockRestore();
    removeItem.mockRestore();
  });

  it('returns no token when storage reads fail during module initialization', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });
    jest.resetModules();
    const helper = await import('../utils/tokenHelper');
    expect(helper.getToken()).toBeNull();
    jest.restoreAllMocks();
  });
});
