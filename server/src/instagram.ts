// Instagram direct messages through Meta's official "Instagram API with Instagram Login". No scraping, no password, no browser.
// Docs: developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api
import type { DB } from './db.ts'
import type { Connector } from './deliver.ts'
import { ApiError, type Link } from './intake.ts'
import { metaCall, metaDoor, metaReceiver } from './meta.ts'

const API = 'https://graph.instagram.com/v27.0'
export interface InstagramKeys { token: string; accountId: string; verifyToken: string; secrets: string[] }
/** Null unless every key is set. Meta's docs do not say which app secret signs Instagram Login deliveries, so both may be given. */
export function readKeys(env: Record<string, string | undefined>): InstagramKeys | null {
  const token = env.INSTAGRAM_ACCESS_TOKEN?.trim(), accountId = env.INSTAGRAM_ACCOUNT_ID?.trim(), verifyToken = env.INSTAGRAM_VERIFY_TOKEN?.trim()
  const secrets = [env.INSTAGRAM_APP_SECRET, env.META_APP_SECRET].map(s => s?.trim()).filter((s): s is string => !!s)
  return token && accountId && verifyToken && secrets.length ? { token, accountId, verifyToken, secrets } : null
}
export const call = (keys: Pick<InstagramKeys, 'token'>, fetcher: typeof fetch, path: string, body?: unknown) => metaCall(API, keys.token, fetcher, path, body)

export function instagram(db: DB, keys: InstagramKeys, onMessage: (conversationId: number) => void, fetcher: typeof fetch = fetch): Link & { door: NonNullable<Link['door']> } {
  let problem = '', username = ''
  const connector: Connector = {
    platform: 'instagram', windowHours: 24, maxBytes: 1000,
    live: () => !!username && !problem,
    status: () => ({ username, problem }),
    async send(userId, text) {
      const r = await call(keys, fetcher, `/${keys.accountId}/messages`, { recipient: { id: userId }, message: { text } })
      if (typeof r.message_id !== 'string') throw new ApiError('Instagram did not confirm the message.')
      return r.message_id
    },
  }
  /** Asks Instagram who we are. Until this works, nothing is sent. */
  async function check() {
    try {
      const me = await call(keys, fetcher, '/me?fields=user_id,username')
      if (String(me.user_id) !== keys.accountId) throw new ApiError('INSTAGRAM_ACCOUNT_ID does not belong to this access token.')
      username = me.username; problem = ''
    } catch (e) { problem = (e as Error).message }
    return { username, problem }
  }
  const receive = metaReceiver(db, 'instagram', 'instagram', keys.accountId, async from => String((await call(keys, fetcher, `/${encodeURIComponent(from)}?fields=username`)).username ?? ''))
  return { connector, check, door: metaDoor('instagram', keys.verifyToken, keys.secrets, receive, onMessage) }
}
