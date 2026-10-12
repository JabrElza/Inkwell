export const inputClass = (error) =>
  `w-full px-4 py-3 rounded-xl text-sm outline-none transition-colors duration-200 ease-out bg-card text-foreground border-[1.5px] ${
    !error ? 'border-border focus:border-primary' : error.level === 'warning' ? 'border-warning' : 'border-danger'
  }`

export const submitClass =
  'inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl font-semibold text-sm transition-all duration-200 ease-out bg-primary text-primary-foreground hover:opacity-90 active:scale-[0.98] disabled:bg-border disabled:text-muted-foreground disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:opacity-60 disabled:active:scale-100 aria-disabled:bg-border aria-disabled:text-muted-foreground aria-disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:hover:opacity-60 aria-disabled:active:scale-100'