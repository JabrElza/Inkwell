// Backend replies with plain text, newline-separated `key : value` pairs (see backend/Response.php).
function parseTextResponse(text) {
  const result = {}
  for (const line of text.split('\n')) {
    const separatorIndex = line.indexOf(':')
    if (separatorIndex === -1) continue

    const key = line.slice(0, separatorIndex).trim()
    let value = line.slice(separatorIndex + 1).trim()

    if (value === 'true') value = true
    else if (value === 'false') value = false
    else if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)

    result[key] = value
  }
  return result
}

// Relative path so this works unmodified regardless of which host/subpath the app is deployed under.
export async function fetchSession() {
  // Session state is per-user and must never be served from a cached copy (browser or intermediary).
  const response = await fetch('backend/Session.php', { credentials: 'include', cache: 'no-store' })
  const data = parseTextResponse(await response.text())
  return {
    guest: data.guest !== false,
    username: typeof data.username === 'string' ? data.username : null,
    language: typeof data.language === 'string' ? data.language : null,
  }
}

// backend/SignIn.php expects a POST with form-encoded `email` and `password` fields.
export async function signIn(email, password) {
  const response = await fetch('backend/SignIn.php', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password }),
  })
  const data = parseTextResponse(await response.text())
  return {
    success: data.success === true,
    error: typeof data.error === 'string' ? data.error : null,
  }
}

export async function logout() {
  const response = await fetch('backend/Logout.php', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
  })
  const text = await response.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = parseTextResponse(text)
  }

  return {
    success: response.ok && data.success === true,
  }
}

export async function setLanguage(language) {
  const body = new FormData()
  body.append('language', language)
  const response = await fetch('backend/SetLanguage.php', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    body,
  })
  const text = await response.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = parseTextResponse(text)
  }

  if (!response.ok || data.success !== true) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Unable to update language')
  }

  return data
}

// backend/SignUp.php expects a POST with the Sign Up form fields.
export async function signUp(
  firstName,
  lastName,
  username,
  email,
  password,
  accountType
) {
  const response = await fetch('backend/SignUp.php', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      first_name: firstName,
      last_name: lastName,
      username,
      email,
      password,
      account_type: accountType,
    }),
  })

  const data = parseTextResponse(await response.text())

  return {
    success: data.success === true,
    error: typeof data.error === 'string' ? data.error : null,
  }
}

function postForm(url, fields) {
  return fetch(url, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),
  })
}

async function parseResult(response) {
  const data = parseTextResponse(await response.text())
  return {
    success: data.success === true,
    error: typeof data.error === 'string' ? data.error : null,
  }
}

// backend/RequestPasswordReset.php expects a POST with the form-encoded `email` field.
export async function requestPasswordReset(email) {
  return parseResult(await postForm('backend/RequestPasswordReset.php', { email }))
}

// GET backend/ResetPassword.php reports whether the browser holds no, a valid, or an invalid reset token.
export async function fetchResetTokenState() {
  const response = await fetch('backend/ResetPassword.php', { credentials: 'include', cache: 'no-store' })
  const data = parseTextResponse(await response.text())
  return data.tokenState === 'valid' || data.tokenState === 'invalid' ? data.tokenState : 'none'
}

// POST backend/ResetPassword.php expects form-encoded `password` and `confirm_password` fields.
export async function resetPassword(password, confirmPassword) {
  return parseResult(
    await postForm('backend/ResetPassword.php', { password, confirm_password: confirmPassword })
  )
}