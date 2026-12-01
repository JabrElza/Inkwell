import { useHolidayTheme } from '../context/holiday-theme-context.js'
import { themeOptions } from '../lib/holidayTheme.js'

export default function WebsiteThemeSetting() {
  const { preference, status, error, save, reload } = useHolidayTheme()
  return (
    <section className="space-y-3 rounded-xl border border-border p-4" aria-labelledby="website-theme-heading">
      <h2 id="website-theme-heading" className="text-sm font-semibold">Website Theme</h2>
      <label htmlFor="website-theme" className="block text-sm text-muted-foreground">Choose your website appearance</label>
      <select id="website-theme" value={preference} disabled={status !== 'ready'} onChange={event => save(event.target.value)} className="w-full rounded-lg border border-border bg-card px-3 py-2 text-card-foreground sm:max-w-xs">
        {themeOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <p className="text-sm text-muted-foreground">Auto follows the holiday season. Default disables holiday colors without changing light or dark mode.</p>
      {status === 'loading' && <p role="status">Loading theme preference…</p>}
      {status === 'saving' && <p role="status">Saving theme preference…</p>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {status === 'error' && <button type="button" onClick={reload} className="rounded-md border border-border px-3 py-2">Try again</button>}
    </section>
  )
}
