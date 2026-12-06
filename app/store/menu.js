import { createSlice } from '@reduxjs/toolkit'

const menuSlice = createSlice({
  name: 'menu',
  initialState: [],
  reducers: {
    setMenu: (state, payload) => { state.menu = [ ...state.menu, ...payload ] },
    getMenu: (state) => { return state.menu },
  },
})

export const { setMenu, getMenu } = menuSlice.actions
export default menuSlice.reducer