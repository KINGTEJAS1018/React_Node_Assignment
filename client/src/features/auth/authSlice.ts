import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { User } from '../../types/auth.types';
import { clearToken, getToken, setToken } from '../../utils/tokenHelper';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isRestoring: boolean;
}

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  isRestoring: Boolean(getToken()),
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action: PayloadAction<{ user: User; token?: string }>) {
      if (action.payload.token) {
        setToken(action.payload.token);
      }
      state.user = action.payload.user;
      state.isAuthenticated = true;
      state.isRestoring = false;
    },
    clearCredentials(state) {
      clearToken();
      state.user = null;
      state.isAuthenticated = false;
      state.isRestoring = false;
    },
    setRestoring(state, action: PayloadAction<boolean>) {
      state.isRestoring = action.payload;
    },
  },
});

export const { setCredentials, clearCredentials, setRestoring } = authSlice.actions;

export const selectCurrentUser = (state: { auth: AuthState }) => state.auth.user;
export const selectIsAuthenticated = (state: { auth: AuthState }) =>
  state.auth.isAuthenticated;
export const selectIsRestoring = (state: { auth: AuthState }) =>
  state.auth.isRestoring;

export default authSlice.reducer;
