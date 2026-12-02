/** Learner-facing text for the API error codes of the sign-in endpoints. */
const messages: Record<string, string> = {
  invalid_request: 'the request was not valid',
  invalid_grant: 'the link or code is invalid, expired or already used',
  access_denied: 'the provider gave no verified email',
  conflict: 'an account with this email exists but its email is not verified',
  unauthorized: 'you are signed out',
}

export function authErrorMessage(code: unknown): string {
  return (typeof code === 'string' && messages[code]) || 'could not reach the API'
}

/** Reads the `error` code of an API error body. */
export const errorCode = (body: unknown): unknown =>
  typeof body === 'object' && body !== null && 'error' in body ? body.error : undefined
