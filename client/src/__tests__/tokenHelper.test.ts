import { clearToken, getToken, setToken } from '../utils/tokenHelper';

describe('tokenHelper', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('stores, retrieves, and clears token', () => {
    expect(getToken()).toBeNull();
    setToken('abc.123.xyz');
    expect(getToken()).toBe('abc.123.xyz');
    clearToken();
    expect(getToken()).toBeNull();
  });
});
