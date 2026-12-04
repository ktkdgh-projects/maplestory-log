const DISCORD_API = 'https://discord.com/api/v10'

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

async function discordApi<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const { discordBotToken } = useRuntimeConfig()
  const res = await fetch(DISCORD_API + path, { ...init, headers: { 'Authorization': `Bot ${discordBotToken}`, 'Content-Type': 'application/json' } })
  // 메시지를 연달아 지우면 잠깐 막히므로, 디스코드가 알려 준 만큼 기다렸다 한 번 더 보낸다
  if (res.status === 429 && !retried) {
    const wait = Number((await res.json().catch(() => null) as { retry_after?: number } | null)?.retry_after ?? 1)
    await sleep(Math.min(wait, 5) * 1000)
    return discordApi(path, init, true)
  }
  if (!res.ok) throw new Error(`discord ${res.status} ${path.replace(/^\/webhooks\/.*/, '/webhooks/…')}`)
  return (res.status === 204 ? undefined : await res.json()) as T
}

export const sendDiscordMessage = (channelId: string, body: object) => discordApi<{ id: string }>(`/channels/${channelId}/messages`, { method: 'POST', body: JSON.stringify(body) })
type ReplyTarget = { application_id?: string, token?: string }
const replyPath = (interaction: ReplyTarget) => `/webhooks/${interaction.application_id}/${interaction.token}/messages/@original`
// 먼저 보낸 응답이 디스코드에 닿은 뒤에야 그 답을 고치거나 지울 수 있다
const REPLY_READY_MS = 400

// 디스코드는 3초 안에 답해야 해서, 먼저 「처리 중」으로 답해 두고 일을 마친 뒤 그 답을 run 결과로 고친다(null이면 지우고, 실패하면 이유를 적는다). 고친 답의 id를 돌려준다
export async function finishDiscordReply(interaction: ReplyTarget, run: () => Promise<object | null>): Promise<string | null> {
  const started = Date.now()
  let body: object | null
  try {
    body = await run()
  }
  catch (error) {
    const { statusCode, message } = (error ?? {}) as { statusCode?: number, message?: string }
    // 사람에게 보여 줄 말로 던진 오류(createError)만 그대로 쓴다
    const shown = statusCode ? message : null
    if (!shown) console.error('[leda] 처리 실패', String(message ?? error))
    body = { content: shown ?? '잠시 문제가 생겼어요. 다시 눌러 주세요.', embeds: [], components: [] }
  }
  await sleep(Math.max(0, REPLY_READY_MS - (Date.now() - started)))
  try {
    if (!body) {
      await discordApi(replyPath(interaction), { method: 'DELETE' })
      return null
    }
    return (await discordApi<{ id: string }>(replyPath(interaction), { method: 'PATCH', body: JSON.stringify(body) })).id
  }
  catch (error) {
    console.error('[leda] 답 고치기 실패', String((error as Error)?.message ?? error))
    return null
  }
}

// 먼저 「받았다」고만 답해 둔 버튼 메시지를 뒤에서 고친다. 실패해도 원래 메시지는 그대로 둔다
export async function editDiscordReply(interaction: ReplyTarget, body: object) {
  await sleep(REPLY_READY_MS)
  await discordApi(replyPath(interaction), { method: 'PATCH', body: JSON.stringify(body) }).catch(error => console.error('[leda] 답 고치기 실패', String(error?.message ?? error)))
}
// 고정하려면 채널에서 봇에게 "메시지 고정" 권한이 있어야 한다
export const pinDiscordMessage = (channelId: string, messageId: string) => discordApi(`/channels/${channelId}/messages/pins/${messageId}`, { method: 'PUT' })
export const unpinDiscordMessage = (channelId: string, messageId: string) => discordApi(`/channels/${channelId}/messages/pins/${messageId}`, { method: 'DELETE' })
export const deleteDiscordMessage = (channelId: string, messageId: string) => discordApi(`/channels/${channelId}/messages/${messageId}`, { method: 'DELETE' })
export const editDiscordMessage = (channelId: string, messageId: string, body: object) => discordApi<{ id: string }>(`/channels/${channelId}/messages/${messageId}`, { method: 'PATCH', body: JSON.stringify(body) })

interface Overwrite { id: string, type: 0 | 1, allow: string, deny: string }
interface Role { id: string, permissions: string }
interface Member { user: { id: string, username: string, global_name: string | null, bot?: boolean }, nick: string | null, roles: string[] }

// 빌드 대상이 BigInt 리터럴(1n)을 경고해서 BigInt()로 쓴다
const NONE = BigInt(0)
const ADMINISTRATOR = BigInt(1) << BigInt(3)
const VIEW_CHANNEL = BigInt(1) << BigInt(10)
// 서버 인원이 이보다 많아지면 나눠 받아야 하지만, 파티용 서버라 한 번에 받는다
const MEMBER_LIMIT = 1000

// 디스코드 권한 계산 순서: 서버 역할 → @everyone 덮어쓰기 → 역할 덮어쓰기 → 사람 덮어쓰기
function canView(member: Member, guildId: string, ownerId: string, roles: Map<string, bigint>, overwrites: Overwrite[]) {
  if (member.user.id === ownerId) return true
  let perms = roles.get(guildId) ?? NONE
  for (const id of member.roles) perms |= roles.get(id) ?? NONE
  if (perms & ADMINISTRATOR) return true

  const apply = (list: Overwrite[]) => {
    const deny = list.reduce((n, o) => n | BigInt(o.deny), NONE)
    const allow = list.reduce((n, o) => n | BigInt(o.allow), NONE)
    perms = (perms & ~deny) | allow
  }
  apply(overwrites.filter(o => o.id === guildId))
  apply(overwrites.filter(o => o.type === 0 && o.id !== guildId && member.roles.includes(o.id)))
  apply(overwrites.filter(o => o.type === 1 && o.id === member.user.id))
  return (perms & VIEW_CHANNEL) !== NONE
}

// 이 채널을 볼 수 있는 사람(봇 제외)과 서버에서 쓰는 이름
export async function channelViewers(guildId: string, channelId: string) {
  const [guild, channel, members] = await Promise.all([
    discordApi<{ owner_id: string, roles: Role[] }>(`/guilds/${guildId}`),
    discordApi<{ permission_overwrites?: Overwrite[] }>(`/channels/${channelId}`),
    discordApi<Member[]>(`/guilds/${guildId}/members?limit=${MEMBER_LIMIT}`),
  ])
  const roles = new Map(guild.roles.map(r => [r.id, BigInt(r.permissions)]))
  return members
    .filter(m => !m.user.bot && canView(m, guildId, guild.owner_id, roles, channel.permission_overwrites ?? []))
    .map(m => ({ userId: m.user.id, displayName: m.nick ?? m.user.global_name ?? m.user.username }))
}
