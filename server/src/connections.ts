import type { Connection, Platform } from '../../shared/types.ts'

const FUNCTIONS = ['Connect and sign in', 'Receive messages', 'Send replies', 'Read history', 'Track delivery', 'Handle attachments', 'Report limits and errors']
const planned = (unsupported: string[] = []) => FUNCTIONS.map(name => ({ name, state: unsupported.includes(name) ? 'not_supported' as const : 'planned' as const }))

/** Nothing here may say "connected" until a real message has been received and answered. */
const LIST: { platform: Platform; name: string; summary: string; canStart: boolean; functions: Connection['functions']; needs: string[] }[] = [
  { platform: 'telegram', name: 'Telegram', summary: 'Chosen for live use. The connector is built in Phase 4.', canStart: false, functions: planned(['Read history']), needs: ['A bot token from BotFather', 'The other person must message the bot first'] },
  { platform: 'instagram', name: 'Instagram', summary: 'Chosen for live use. The connector is built in Phase 4.', canStart: false, functions: planned(), needs: ['An Instagram professional account', 'A Meta app set to Live, with messaging permissions', 'Testers added to both the app and the account', 'A public HTTPS address for incoming messages'] },
  { platform: 'whatsapp', name: 'WhatsApp', summary: 'Connector code will be written and shown, not live.', canStart: false, functions: planned(['Read history']), needs: ['A Meta business app with a WhatsApp number', 'Recipients added to the test list'] },
  { platform: 'messenger', name: 'Messenger', summary: 'Connector code will be written and shown, not live.', canStart: false, functions: planned(), needs: ['A Facebook Page', 'A Meta app with messaging permission'] },
  { platform: 'x', name: 'X', summary: 'Connector code will be written and shown, not live.', canStart: true, functions: planned(), needs: ['An X developer account with paid credits'] },
  { platform: 'web', name: 'Shop websites', summary: 'A controlled browser that adapts to each site. Built in Phase 5.', canStart: true, functions: planned(['Read history', 'Track delivery']), needs: ['Written permission for each website used'] },
]
export const connections = (): Connection[] => LIST.map(c => ({ ...c, status: 'pending' }))
