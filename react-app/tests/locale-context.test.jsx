// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import '../src/i18n/index.js'
import { LocaleProvider } from '../src/i18n/LocaleContext.jsx'
import { useLocale } from '../src/i18n/useLocale.js'
import Landing from '../src/pages/Landing.jsx'

const auth = vi.hoisted(() => ({
  current: {
    loading: false,
    guest: true,
    language: null,
    updateSessionLanguage: vi.fn(),
  },
}))

vi.mock('../src/context/useAuth.js', () => ({
  useAuth: () => auth.current,
}))

function CurrentLocale() {
  const { language } = useLocale()
  return <span>{language}</span>
}

describe('LocaleProvider', () => {
  afterEach(cleanup)

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    auth.current = {
      loading: false,
      guest: true,
      language: null,
      updateSessionLanguage: vi.fn(),
    }
    Object.defineProperty(navigator, 'languages', {
      configurable: true,
      value: ['en-US'],
    })
  })

  it('remembers the latest account language for guest pages', async () => {
    localStorage.setItem('inkwell-language', 'pt-BR')
    const view = render(
      <LocaleProvider>
        <CurrentLocale />
      </LocaleProvider>,
    )

    await waitFor(() => expect(screen.getByText('pt-BR')).toBeTruthy())

    await act(async () => {
      auth.current = { ...auth.current, guest: false, language: 'pt-BR', username: 'first' }
      view.rerender(
        <LocaleProvider>
          <CurrentLocale />
        </LocaleProvider>,
      )
    })
    await waitFor(() => expect(screen.getByText('pt-BR')).toBeTruthy())
    expect(localStorage.getItem('inkwell-language')).toBe('pt-BR')

    await act(async () => {
      auth.current = { ...auth.current, language: 'en-US', username: 'second' }
      view.rerender(
        <LocaleProvider>
          <CurrentLocale />
        </LocaleProvider>,
      )
    })
    await waitFor(() => expect(screen.getByText('en-US')).toBeTruthy())
    expect(localStorage.getItem('inkwell-language')).toBe('en-US')

    await act(async () => {
      auth.current = { ...auth.current, guest: true, language: null, username: null }
      view.rerender(
        <LocaleProvider>
          <CurrentLocale />
        </LocaleProvider>,
      )
    })
    await waitFor(() => expect(screen.getByText('en-US')).toBeTruthy())
  })

  it('offers the browser language on the landing page and remembers an accepted choice', async () => {
    localStorage.setItem('inkwell-language', 'pt-BR')
    render(
      <MemoryRouter>
        <LocaleProvider>
          <Landing />
        </LocaleProvider>
      </MemoryRouter>,
    )

    const yesButton = await screen.findByRole('button', { name: 'Yes' })
    expect(screen.getByText('This page is in a different language. Switch to English (United States)?')).toBeTruthy()

    fireEvent.click(yesButton)

    await waitFor(() => expect(localStorage.getItem('inkwell-language')).toBe('en-US'))
    await waitFor(() => expect(document.documentElement.lang).toBe('en-US'))
    expect(screen.queryByRole('button', { name: 'Yes' })).toBeNull()
  })

  it('does not offer a language suggestion without a remembered locale', async () => {
    render(
      <MemoryRouter>
        <LocaleProvider>
          <Landing />
        </LocaleProvider>
      </MemoryRouter>,
    )

    await screen.findByText('Your stories deserve to be read.')
    expect(screen.queryByText(/Switch to English/)).toBeNull()
  })
})
