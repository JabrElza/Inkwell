import { createContext, useContext } from 'react'

export const HolidayThemeContext = createContext(null)
export function useHolidayTheme() { return useContext(HolidayThemeContext) }
