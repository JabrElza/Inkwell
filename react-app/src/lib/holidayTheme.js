export const themeOptions = [
  ['auto', 'Auto'], ['default', 'Default'], ['thanksgiving', 'Thanksgiving'],
  ['christmas', 'Christmas'], ['new_years', "New Year's"],
]

export function resolveHolidayTheme(preference, date = new Date()) {
  if (preference !== 'auto') return preference
  const month = date.getMonth() + 1
  const day = date.getDate()
  if ((month === 12 && day >= 26) || (month === 1 && day <= 7)) return 'new_years'
  if (month === 12) return 'christmas'
  if (month === 11 && day >= 15) return 'thanksgiving'
  return 'default'
}

export function themeDate() {
  // Optional per-tab test override; normal users use the local calendar date.
  try {
    const value = sessionStorage.getItem('inkwell-theme-test-date')
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const date = new Date(`${value}T12:00:00`)
      if (!Number.isNaN(date.getTime())) return date
    }
  } catch { /* Storage may be unavailable. */ }
  return new Date()
}

export async function themeRequest(preference, signal) {
  const response = await fetch(`backend/${preference === undefined ? 'Get' : 'Update'}ThemePreference.php`, {
    credentials: 'include', cache: 'no-store', signal,
    ...(preference === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themePreference: preference }),
    }),
  })
  const data = await response.json()
  if (!response.ok || data.success !== true || !themeOptions.some(([value]) => value === data.themePreference)) {
    throw new Error(data.error || 'Unable to access website theme preference.')
  }
  return data.themePreference
}
