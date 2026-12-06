import { createSlice } from "@reduxjs/toolkit";

const userSlice = createSlice({
  name: "user",
  initialState: {},
  reducers: {
    setUser: (state, payload) => {
      state.user = { ...state, ...payload };
    },
    getUser: (state) => {
      return state;
    },
  },
});

export const { setUser, getUser } = userSlice.actions;
export default userSlice.reducer;
