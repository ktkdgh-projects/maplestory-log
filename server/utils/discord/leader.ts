import type { H3Event } from 'h3'
import type { PartyLeadAction, PartyLeadResponse } from '#shared/types'
import { PARTY_SLOTS_PER_DAY } from '#shared/data/party'
import type { PartyDoc, WeekDoc, WeekStep } from './db'
import { useBotCollections } from './db'
import { finishDiscordReply } from './api'
import { PARTY_COLOR, PARTY_EPHEMERAL, PARTY_NOT_MEMBER, RESPONSE, partyNotice, partyOfInteraction, type DiscordInteraction } from './party'
import { partyOfBotUser } from './webAuth'
import { WEEK_STEPS, clearPosts, confirmWeek, partyWeek, patchWeek, runWeekStep, slotLabel, memberVotes, weekConflicts, weekRanking, weekStepTime, withWeekLock } from './week'

// 버튼 id: lead:confirm:<주>, lead:pick:<칸>:<주>
const STEP_LABELS: Record<WeekStep, string> = {
  announce: '시간 적기 알림',
  remindSubmit: '미제출자 태그',
  startVote: '마감하고 투표 시작',
  askConfirm: '투표 마감',
  autoConfirm: '자동 확정',
  notice: '보스 시간 공지',
  remindBoss: '30분 전 알림',
}
const LEADER_ONLY = '파티장만 쓸 수 있어요.'

// 파티장 화면(웹)은 로그인한 사람이 그 파티의 파티장일 때만 쓴다
export async function requirePartyLeader(event: H3Event, partyId: unknown) {
  const found = await partyOfBotUser(event, partyId)
  if (found.userId !== found.party.leaderId) throw createError({ statusCode: 403, message: LEADER_ONLY })
  return found
}

// 파티장 화면(웹)에 보여 줄 이번 주 상태
export async function leaderState(party: PartyDoc, doc: WeekDoc, note = ''): Promise<PartyLeadResponse> {
  const { availability } = await useBotCollections()
  const [submitted, conflicts] = await Promise.all([
    availability.find({ userId: { $in: party.members.map(m => m.userId) }, week: doc.week }, { projection: { userId: 1, slots: 1 } }).toArray(),
    weekConflicts(party, doc.week),
  ])
  // 이번 주만 일부 요일을 받을 때는 그 전 요일에 적어 둔 시간을 빼고 보여 준다
  const firstSlot = (doc.custom?.fromDay ?? 0) * PARTY_SLOTS_PER_DAY
  const slotsOf = new Map(submitted.map(d => [d.userId, d.slots.filter(slot => slot >= firstSlot)]))
  return {
    week: doc.week,
    partyName: party.name,
    note,
    phase: doc.phase,
    members: party.members.map(m => ({ character: m.character, submitted: slotsOf.has(m.userId), voted: doc.votes[m.userId] !== undefined, slots: slotsOf.get(m.userId) ?? null })),
    candidates: weekRanking(party, doc).map(c => ({ slot: c.slot, label: slotLabel(doc.week, c.slot), votes: c.votes, missing: c.missing, conflict: conflicts.has(c.slot) })),
    confirmed: doc.confirmed === null ? null : { slot: doc.confirmed, label: slotLabel(doc.week, doc.confirmed) },
    steps: WEEK_STEPS.map(step => ({ key: step, label: STEP_LABELS[step], at: weekStepTime(doc, step)?.toISOString() ?? null, done: !!doc.done[step] })),
    changeOpen: !!doc.change,
    customFromDay: doc.custom?.fromDay ?? null,
  }
}

const HOUR_MS = 60 * 60 * 1000
// 이번 주만 다르게: 마감 3시간 전 미제출 태그 → 마감에 투표 → 3시간 뒤 투표 마감(평소와 같은 간격). 6시간 뒤 공지는 확정 때 못 올렸을 때만 쓴다
const CUSTOM_OFFSETS: Partial<Record<WeekStep, number>> = { remindSubmit: -3 * HOUR_MS, startVote: 0, askConfirm: 3 * HOUR_MS, autoConfirm: 5 * HOUR_MS + 50 * 60 * 1000, notice: 6 * HOUR_MS }

// 그 주의 진행을 처음으로 되돌리고, 고른 마감과 요일로 지금 알림을 올린다. 이미 적어 둔 시간은 남는다
async function restartCustomWeek(party: PartyDoc, doc: WeekDoc, deadline: string | undefined, fromDay: number | undefined): Promise<WeekDoc> {
  const end = new Date(deadline ?? '')
  if (!Number.isInteger(fromDay) || fromDay! < 0 || fromDay! > 6) throw createError({ statusCode: 400, message: '받을 요일을 골라 주세요.' })
  if (Number.isNaN(end.getTime()) || end.getTime() <= Date.now()) throw createError({ statusCode: 400, message: '마감은 지금보다 뒤로 정해 주세요.' })
  // 월요일 0시에 시간표·파티장 화면이 다음 주로 넘어가므로, 자동 확정까지 그 전에 끝나야 한다
  if (end.getTime() + CUSTOM_OFFSETS.autoConfirm! > kstDayStart(addDays(doc.week, 4)).getTime()) throw createError({ statusCode: 400, message: '마감이 너무 늦어요. 그 주 일요일 저녁 6시까지 정해 주세요.' })

  const now = new Date()
  const steps = Object.fromEntries(Object.entries(CUSTOM_OFFSETS).map(([step, offset]) => [step, new Date(end.getTime() + offset)]))
  const { weeks } = await useBotCollections()
  // 다시 시작하는 주에 이미 올라간 알림·투표·공지는 지운다
  await clearPosts(party, doc, 'all')
  await weeks.deleteOne({ _id: doc._id })
  let fresh = await patchWeek(await partyWeek(party._id, doc.week), { custom: { steps: { ...steps, announce: now }, fromDay } })
  // 미제출 태그 시각이 이미 지났으면 건너뛴다
  if (steps.remindSubmit!.getTime() <= now.getTime()) fresh = await patchWeek(fresh, { 'done.remindSubmit': now })
  return runWeekStep(party, fresh, 'announce')
}

// 파티장이 누른 동작 하나를 처리하고, 바뀐 주와 알려 줄 말을 돌려준다. 두 번 눌러도 한 번만 돌게 주를 잠근다
export function leaderAct(party: PartyDoc, week: WeekDoc, action: PartyLeadAction): Promise<{ doc: WeekDoc, note: string }> {
  return withWeekLock(week._id, doc => actOnWeek(party, doc, action))
}

async function actOnWeek(party: PartyDoc, doc: WeekDoc, { action, step, slot, deadline, fromDay }: PartyLeadAction): Promise<{ doc: WeekDoc, note: string }> {
  const bad = (message: string) => createError({ statusCode: 400, message })
  if (action === 'custom') return { doc: await restartCustomWeek(party, doc, deadline, fromDay), note: '이번 주만 다른 일정으로 다시 시작했어요. 채널에 알림을 올렸어요.' }
  if (action === 'run') {
    if (!step || !WEEK_STEPS.includes(step)) throw bad('없는 단계예요.')
    const before = new Set((doc.posts ?? []).map(p => p.id))
    const updated = await runWeekStep(party, doc, step)
    const posted = (updated.posts ?? []).some(p => !before.has(p.id))
    if (step === 'startVote' && updated.phase !== 'vote') return { doc: updated, note: '모두 되는 시간이 없어서 투표를 열지 못했어요.' }
    return { doc: updated, note: posted ? `${STEP_LABELS[step]}: 채널에 올렸어요.` : `${STEP_LABELS[step]}: 지금은 올릴 게 없어요.` }
  }
  if (action === 'pick') {
    if (slot === undefined || !doc.candidates.some(c => c.slot === slot) || (await weekConflicts(party, doc.week)).has(slot)) throw bad('고를 수 없는 시간이에요.')
    return { doc: await confirmWeek(party, doc, slot), note: `${slotLabel(doc.week, slot)}로 확정하고 채널에 공지했어요.` }
  }
  throw bad('없는 동작이에요.')
}

// 채널의 "결과 보고 확정" 버튼: 투표 결과를 보고 그 자리에서 고른다. 파티원의 다른 일정과 겹치는 시간은 고를 수 없다
async function confirmPanel(party: PartyDoc, doc: WeekDoc) {
  const conflicts = await weekConflicts(party, doc.week)
  const ranking = weekRanking(party, doc)
  const lines = ranking.map((c, i) => `${i + 1}위 · **${slotLabel(doc.week, c.slot)}** · ${c.votes}표${c.missing ? ' · 한 명 안 됨' : ''}${conflicts.has(c.slot) ? ' · 파티원 일정과 겹쳐요' : ''}`)
  const picks = ranking.map(c => ({ type: 2, style: c.slot === doc.confirmed ? 3 : 1, label: slotLabel(doc.week, c.slot), custom_id: `lead:pick:${c.slot}:${doc.week}`, disabled: conflicts.has(c.slot) }))
  return {
    embeds: [{
      title: `투표 결과 · ${memberVotes(party, doc).length} / ${party.members.length}명 투표`,
      description: `${lines.join('\n')}\n\n확정할 시간을 눌러 주세요.`,
      color: PARTY_COLOR,
    }],
    components: [picks.slice(0, 5), picks.slice(5)].filter(row => row.length).map(components => ({ type: 1, components })),
    allowed_mentions: { parse: [] },
  }
}

// 서버가 막 깨어나 DB에 붙거나 공지를 올리면 3초를 넘기므로, 누르자마자 「처리 중」으로 답하고 뒤에서 처리한다
export function runLeaderAction(interaction: DiscordInteraction, event: H3Event) {
  const [, action, ...rest] = interaction.data!.custom_id!.split(':')
  const week = rest.at(-1)!
  const leaderParty = async () => {
    const found = await partyOfInteraction(interaction)
    if (!found) throw createError({ statusCode: 403, message: PARTY_NOT_MEMBER })
    if (found.userId !== found.party.leaderId) throw createError({ statusCode: 403, message: LEADER_ONLY })
    return { party: found.party, doc: await partyWeek(found.party._id, week) }
  }

  if (action === 'confirm') {
    event.waitUntil(finishDiscordReply(interaction, async () => {
      const { party, doc } = await leaderParty()
      if (!doc.candidates.length) throw createError({ statusCode: 400, message: '아직 투표 후보가 없어요.' })
      return confirmPanel(party, doc)
    }))
    // 나만 보이는 「생각하는 중…」 답을 먼저 띄운다
    return { type: RESPONSE.deferredMessage, data: { flags: PARTY_EPHEMERAL } }
  }
  if (action === 'pick') {
    const slot = Number(rest[0])
    // 확정이 끝나면 채널에 공지가 올라가므로, 나만 보이던 결과 창은 지운다
    event.waitUntil(finishDiscordReply(interaction, async () => {
      const { party, doc } = await leaderParty()
      await leaderAct(party, doc, { action: 'pick', slot })
      return null
    }))
    // 누른 즉시 버튼을 걷어 내 한 번 더 누를 수 없게 하고, 처리 중인 걸 보여 준다
    return { type: RESPONSE.updateMessage, data: { content: `⏳ **${slotLabel(week, slot)}**로 확정하는 중이에요…`, embeds: [], components: [] } }
  }
  return partyNotice('아직 없는 기능이에요.')
}
