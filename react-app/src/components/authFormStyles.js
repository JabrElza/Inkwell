export const inputClass = (error) =>
  `w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] ${
    !error ? 'border-border focus:border-primary' : error.level === 'warning' ? 'border-warning' : 'border-danger'
  }`

export const submitClass =
  'w-full py-3 rounded-xl font-semibold text-sm transition-all bg-primary text-primary-foreground hover:opacity-90 active:scale-[0.98] disabled:bg-border disabled:text-muted-foreground disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:opacity-60 disabled:active:scale-100'
