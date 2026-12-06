import { configureStore } from '@reduxjs/toolkit'
import menuReducer from './menu'
import userReducer from './user'

export default (renducers) =>  configureStore({
  reducer: {
    menu: menuReducer,
    user: userReducer,
    ...renducers
  },
})