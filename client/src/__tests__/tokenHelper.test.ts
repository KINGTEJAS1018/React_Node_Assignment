import { clearToken, getToken, setToken } from '../utils/tokenHelper';

describe('tokenHelper', () => {
  beforeEach(() => {
    clearToken();
  });

  it('stores, retrieves, and clears token in memory', () => {
    expect(getToken()).toBeNull();
    setToken('abc.123.xyz');
    expect(getToken()).toBe('abc.123.xyz');
    clearToken();
    expect(getToken()).toBeNull();
  });
});
