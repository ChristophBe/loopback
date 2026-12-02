import createClient from 'openapi-fetch'

import type { paths } from './gen/api'

export type Session = {
  getAccessToken: () => string | undefined
  refresh: () => Promise<boolean>
}

export const apiBaseUrl = '/api/v1'

const refreshPath = '/auth/refresh'

/**
 * The one place that talks to the generated client. Every request carries the
 * X-Time-Zone header. With a session it also sends the bearer token and, on a
 * 401, refreshes the tokens and repeats the request once.
 */
export function createApi(
  baseUrl = apiBaseUrl,
  fetchImpl?: typeof globalThis.fetch,
  session?: Session,
) {
  const send = (request: Request) => (fetchImpl ?? globalThis.fetch)(request)

  const prepare = (request: Request) => {
    request.headers.set('X-Time-Zone', Intl.DateTimeFormat().resolvedOptions().timeZone)
    const token = session?.getAccessToken()
    if (token) request.headers.set('Authorization', `Bearer ${token}`)
    return request
  }

  const fetch = async (request: Request) => {
    // The body can be sent once, so keep a copy for the repeat after a refresh.
    const retry = session ? request.clone() : undefined
    const sent = session?.getAccessToken()
    const response = await send(prepare(request))
    if (
      !session ||
      !retry ||
      response.status !== 401 ||
      new URL(request.url).pathname.endsWith(refreshPath)
    ) {
      return response
    }
    // Another request may have refreshed the tokens while this one was in flight.
    if (session.getAccessToken() === sent && !(await session.refresh())) return response
    return send(prepare(retry))
  }

  return createClient<paths>({ baseUrl, fetch })
}

export type Api = ReturnType<typeof createApi>
