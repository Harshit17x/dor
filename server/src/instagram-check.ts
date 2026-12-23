// `npm run instagram`: checks the keys in .env and asks Instagram to deliver messages. Prints no secrets.
import { existsSync } from 'node:fs'
import { call, readKeys } from './instagram.ts'
if (existsSync('.env')) process.loadEnvFile('.env')
const token = process.env.INSTAGRAM_ACCESS_TOKEN?.trim()
if (!token) { console.log('INSTAGRAM_ACCESS_TOKEN is missing in .env. See docs/INSTAGRAM.md.'); process.exit(1) }
try {
  const me = await call({ token }, fetch, '/me?fields=user_id,username')
  console.log(`The access token works. It belongs to @${me.username}.`)
  if (process.env.INSTAGRAM_ACCOUNT_ID?.trim() !== String(me.user_id)) { console.log(`Put this line in .env, then run this again:\nINSTAGRAM_ACCOUNT_ID=${me.user_id}`); process.exit(1) }
  const missing = ['INSTAGRAM_VERIFY_TOKEN', 'INSTAGRAM_APP_SECRET'].filter(k => !process.env[k]?.trim())
  if (!readKeys(process.env)) { console.log(`Still missing in .env: ${missing.join(', ')}`); process.exit(1) }
  await call({ token }, fetch, `/${me.user_id}/subscribed_apps?subscribed_fields=messages`, {})
  console.log('Instagram will now deliver new messages. Restart Dor to use it.')
} catch (e) { console.log(`Instagram said no: ${(e as Error).message}`); process.exit(1) }
