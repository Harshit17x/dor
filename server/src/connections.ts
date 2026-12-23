import type { Connection, Platform } from '../../shared/types.ts'
import type { Connectors } from './deliver.ts'

const FUNCTIONS = ['Connect and sign in', 'Receive messages', 'Send replies', 'Read history', 'Track delivery', 'Handle attachments', 'Report limits and errors']

/** Written and tested against a pretend service. Attachments are noted, not fetched. */
const built = (unsupported: string[] = []) => FUNCTIONS.map(name => ({ name, state: unsupported.includes(name) ? 'not_supported' as const : ['Handle attachments', 'Read history'].includes(name) ? 'planned' as const : 'built' as const }))

/** Nothing here may say "connected" until a real message has been received and answered. */
const LIST: { platform: Platform; name: string; summary: string; canStart: boolean; functions: Connection['functions']; needs: string[] }[] = [
  { platform: 'telegram', name: 'Telegram', summary: 'Built, waiting for keys. Steps are in docs/TELEGRAM.md.', canStart: false, functions: built(['Read history']), needs: ['A bot token from BotFather', 'The other person must message the bot first'] },
  { platform: 'instagram', name: 'Instagram', summary: 'Built, waiting for keys. Steps are in docs/INSTAGRAM.md.', canStart: false, functions: built(['Read history']), needs: ['An Instagram professional account', 'A Meta app set to Live, with messaging permissions', 'Testers added to both the app and the account', 'A public HTTPS address for incoming messages'] },
  { platform: 'whatsapp', name: 'WhatsApp', summary: 'Built, never run with the real service. It has no keys.', canStart: false, functions: built(['Read history']), needs: ['A Meta business app with a WhatsApp number', 'Recipients added to the test list', 'A public HTTPS address for incoming messages'] },
  { platform: 'messenger', name: 'Messenger', summary: 'Built, never run with the real service. It has no keys.', canStart: false, functions: built(), needs: ['A Facebook Page', 'A Meta app with messaging permission, and access to profile names', 'A public HTTPS address for incoming messages'] },
  { platform: 'x', name: 'X', summary: 'Built, never run with the real service. It has no keys.', canStart: true, functions: built(), needs: ['An X developer account with paid credits', 'A user access token with permission to read and write direct messages'] },
  { platform: 'web', name: 'Shop websites', summary: 'Ready to open an approved website. Not used yet.', canStart: true, functions: FUNCTIONS.map(name => ({ name, state: ['Read history', 'Track delivery', 'Handle attachments', 'Connect and sign in'].includes(name) ? 'not_supported' as const : 'built' as const })), needs: ['Google Chrome on this computer', 'Written permission for each website used'] },
]
export const connections = (live: Connectors, proven: (p: Platform) => 'yes' | 'own' | 'no', off: (p: Platform) => boolean = () => false): Connection[] => LIST.map(c => {
  if (off(c.platform)) return { ...c, status: 'pending', summary: 'Switched off by an admin.' }
  const s = live.get(c.platform)?.status()
  // A website has no account to sign in to. It counts as working once a message was sent and answered on one.
  if (c.platform === 'web' && s && !s.problem) return proven('web') === 'yes' ? { ...c, status: 'connected', summary: 'Has written to a website and received an answer.', functions: c.functions.map(f => f.state === 'built' ? { ...f, state: 'ready' } : f) } : proven('web') === 'own' ? { ...c, status: 'restricted', summary: 'Works on the included test shops. Not used on any other website yet.' } : { ...c, status: 'pending' }
  if (!s) return { ...c, status: 'pending' }
  if (s.problem) return { ...c, status: 'error', summary: s.problem }
  if (!s.username) return { ...c, status: 'pending', summary: 'Checking the keys.' }
  return proven(c.platform) === 'yes' ? { ...c, status: 'connected', summary: `Receiving and answering as @${s.username}.`, functions: c.functions.map(f => f.state === 'built' ? { ...f, state: 'ready' } : f) }
    : { ...c, status: 'pending', summary: `The keys work for @${s.username}. Waiting for the first real message and reply.` }
})
