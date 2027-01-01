import type { PartyLeadAction } from '#shared/types'
import { botRateLimit } from '../../utils/discord/db'
import { leaderAct, leaderBossWeek, leaderState, markMember, requirePartyLeader, unmarkMember } from '../../utils/discord/leader'
import { partyCycleWeek, partyWeek } from '../../utils/discord/week'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ p?: unknown } & Partial<PartyLeadAction>>(event)
  const { party, userId } = await requirePartyLeader(event, body?.p)
  await botRateLimit('lead-post', userId, 30, 60)
  const cycle = await partyWeek(party._id, partyCycleWeek())
  // 지각·미참여는 주가 아니라 파티에 적는다
  if (body.action === 'mark' || body.action === 'unmark') {
    const marked = body.action === 'mark' ? await markMember(party, body.memberId, body.kind) : await unmarkMember(party, body.markId)
    return leaderState(marked.party, cycle, userId, marked.note)
  }
  if (body.action !== 'run' && body.action !== 'pick' && body.action !== 'custom' && body.action !== 'move') throw createError({ statusCode: 400, message: '없는 동작이에요.' })

  // 옮기기는 화면에 보여 준 그 보스의 주를 고친다. 그사이 보스가 끝나 다른 주가 됐으면 다시 고르게 한다
  const target = body.action === 'move' ? await leaderBossWeek(party, cycle) : cycle
  if (!target || (body.action === 'move' && target.week !== body.week)) throw createError({ statusCode: 400, message: '옮길 보스가 바뀌었어요. 화면을 새로 열어 주세요.' })

  const { doc, note } = await leaderAct(party, target, {
    action: body.action,
    step: body.step,
    slot: typeof body.slot === 'number' ? body.slot : undefined,
    offset: typeof body.offset === 'number' ? body.offset : undefined,
    deadline: typeof body.deadline === 'string' ? body.deadline : undefined,
    fromDay: typeof body.fromDay === 'number' ? body.fromDay : undefined,
  })
  return leaderState(party, doc.week === cycle.week ? doc : await partyWeek(party._id, cycle.week), userId, note)
})
