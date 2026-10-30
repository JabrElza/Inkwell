// Every request that changes data must carry the CSRF token (see backend/Auth.php, requireCsrfToken).
// Installing this once in main.jsx adds the token header automatically, so every page and every
// future feature is protected without each one having to remember it.

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
// These run before a login session exists, so there is no session cookie to protect.
const EXEMPT_ENDPOINTS = new Set(['SignIn.php', 'SignUp.php', 'RequestPasswordReset.php', 'ResetPassword.php'])
// These change which session the browser holds, so the saved token is no longer valid afterwards.
const SESSION_CHANGING_ENDPOINTS = new Set(['SignIn.php', 'SignUp.php', 'Logout.php'])

let cachedToken = null
let tokenRequest = null

function describeRequest(input, init) {
  const isRequest = typeof Request !== 'undefined' && input instanceof Request
  const url = new URL(isRequest ? input.url : String(input), window.location.href)
  const method = String(init?.method ?? (isRequest ? input.method : 'GET')).toUpperCase()
  return {
    isBackend: url.origin === window.location.origin && url.pathname.includes('/backend/'),
    endpoint: url.pathname.split('/').pop(),
    method,
    isRequest,
  }
}

function loadToken(originalFetch) {
  if (cachedToken) return Promise.resolve(cachedToken)

  if (!tokenRequest) {
    tokenRequest = originalFetch('backend/GetCsrfToken.php', { credentials: 'include', cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        cachedToken = data && typeof data.csrfToken === 'string' ? data.csrfToken : null
        return cachedToken
      })
      .catch(() => null)
      .finally(() => {
        tokenRequest = null
      })
  }

  return tokenRequest
}

async function isTokenRejection(response) {
  try {
    const data = await response.clone().json()
    return data.error === 'Invalid CSRF token'
  } catch {
    return false
  }
}

export function installCsrfFetch() {
  if (window.__csrfFetchInstalled) return
  window.__csrfFetchInstalled = true

  const originalFetch = window.fetch.bind(window)

  window.fetch = async (input, init) => {
    const { isBackend, endpoint, method, isRequest } = describeRequest(input, init)

    if (!isBackend) return originalFetch(input, init)

    if (SAFE_METHODS.has(method) || EXEMPT_ENDPOINTS.has(endpoint)) {
      const response = await originalFetch(input, init)
      if (SESSION_CHANGING_ENDPOINTS.has(endpoint)) cachedToken = null
      return response
    }

    const attempt = async () => {
      const token = await loadToken(originalFetch)
      const headers = new Headers(init?.headers ?? (isRequest ? input.headers : undefined))
      if (token) headers.set('X-CSRF-Token', token)
      return originalFetch(isRequest ? input.clone() : input, { ...init, headers })
    }

    let response = await attempt()

    // The token changes whenever the login session changes. Fetch a fresh one and try once more.
    if (response.status === 403 && (await isTokenRejection(response))) {
      cachedToken = null
      response = await attempt()
    }

    if (SESSION_CHANGING_ENDPOINTS.has(endpoint)) cachedToken = null
    return response
  }
}