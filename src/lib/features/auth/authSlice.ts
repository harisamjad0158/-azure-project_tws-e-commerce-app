import { createSlice, PayloadAction } from "@reduxjs/toolkit";

// Define a type for the slice state
export type User = {
  id: number;
  name: string;
  email: string;
};

export interface AuthState {
  isAuthenticated: boolean;
  currentUser: User | null;
}

// Define the initial state using that type
const initialState: AuthState = {
  isAuthenticated: false,
  currentUser: null,
};

export const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setAuthenticated: (state, action: PayloadAction<boolean>) => {
      state.isAuthenticated = action.payload;
      if (!action.payload) {
        state.currentUser = null;
      }
    },

    removeCurrentUser: (state) => {
      state.currentUser = null;
    },

    setCurrentUser: (state, action: PayloadAction<User | null>) => {
      state.currentUser = action.payload;

    },
  },
});

export const { setAuthenticated, removeCurrentUser, setCurrentUser } =
  authSlice.actions;
export default authSlice.reducer;
