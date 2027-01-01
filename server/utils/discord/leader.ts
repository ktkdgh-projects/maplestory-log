import type { H3Event } from 'h3'
import type { PartyLeadAction, PartyLeadResponse } from '#shared/types'
import { ObjectId } from 'mongodb'
import { PARTY_ABSENT_MAX, partyAbsentTotal, partyBossCells, partyGrid, partyStartSlots } from '#shared/data/party'
import type { PartyDoc, PartyMark, WeekDoc, WeekStep } from './db'
import { useBotCollections } from './db'
import { deleteDiscordMessage, finishDiscordReply, sendDiscordMessage } from './api'
import { PARTY_COLOR, PARTY_EPHEMERAL, PARTY_NOT_MEMBER, RESPONSE, partyCharacter, partyNotice, partyOfInteraction, type DiscordInteraction } from './party'
import { partyOfBotUser } from './webAuth'
import { BOSS_MS, WEEK_STEPS, availabilitySlots, bossLabel, bossStart, clearPosts, confirmWeek, partyCard, partyWeek, patchWeek, runWeekStep, slotClashes, slotLabel, slotStart, memberVotes, weekConflicts, weekRanking, weekStepTime, withWeekLock } from './week'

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

// 파티장이 옮길 수 있는 보스가 있는 주: 아직 안 끝난 지난 주 보스(월~수에 남은 보스)가 먼저, 없으면 이번 주에 확정한 보스
export async function leaderBossWeek(party: PartyDoc, doc: WeekDoc): Promise<WeekDoc | null> {
  const { weeks } = await useBotCollections()
  const last = await weeks.findOne({ partyId: party._id, week: addDays(doc.week, -7), confirmed: { $ne: null } })
  if (last && bossStart(last).getTime() + BOSS_MS > Date.now()) return last
  return doc.confirmed === null ? null : doc
}

const MARK_LABELS = { late: '지각', absent: '미참여' } as const
// 화면에 보여 주는 최근 기록 수
const MARKS_SHOWN = 8
const markCount = (party: PartyDoc, userId: string, kind: PartyMark['kind']) => (party.marks ?? []).filter(m => m.userId === userId && m.kind === kind).length

// 지각·미참여를 적고 채널에 알린다. 벌칙이 걸린 기록이라 누가 몇 번인지 모두가 볼 수 있게 올린다
export async function markMember(party: PartyDoc, memberId: unknown, kind: unknown): Promise<{ party: PartyDoc, note: string }> {
  if ((kind !== 'late' && kind !== 'absent') || !party.members.some(m => m.userId === memberId)) throw createError({ statusCode: 400, message: '파티원과 종류를 다시 골라 주세요.' })
  const userId = memberId as string
  const late = markCount(party, userId, 'late') + Number(kind === 'late')
  const absent = markCount(party, userId, 'absent') + Number(kind === 'absent')
  const total = partyAbsentTotal(late, absent)
  const lines = [
    `**${partyCharacter(party, userId)}** · 지각 ${late}회 · 미참여 ${absent}회`,
    `합산 미참여 **${total} / ${PARTY_ABSENT_MAX}**`,
    ...(kind === 'late' ? ['지각은 파티원에게 각각 10억 메소를 지급해요.'] : []),
    ...(total >= PARTY_ABSENT_MAX ? [`미참여가 ${PARTY_ABSENT_MAX}회가 되어 멤버 교체 대상이에요.`] : []),
  ]
  // 채널에 못 올려도 기록은 남긴다
  const message = await sendDiscordMessage(party.channelId, partyCard(`📝 ${MARK_LABELS[kind]} 기록`, lines.join('\n'), [userId])).catch(() => null)
  const mark: PartyMark = { id: new ObjectId().toHexString(), userId, kind, at: new Date(), messageId: message?.id ?? null }
  const { parties } = await useBotCollections()
  const updated = await parties.findOneAndUpdate({ _id: party._id }, { $push: { marks: mark }, $set: { updatedAt: new Date() } }, { returnDocument: 'after' })
  return { party: updated!, note: `${partyCharacter(party, userId)} ${MARK_LABELS[kind]} 기록을 적고 채널에 알렸어요.` }
}

export async function unmarkMember(party: PartyDoc, markId: unknown): Promise<{ party: PartyDoc, note: string }> {
  const mark = (party.marks ?? []).find(m => m.id === markId)
  if (!mark) throw createError({ statusCode: 400, message: '이미 지운 기록이에요.' })
  const { parties } = await useBotCollections()
  const updated = await parties.findOneAndUpdate({ _id: party._id }, { $pull: { marks: { id: mark.id } }, $set: { updatedAt: new Date() } }, { returnDocument: 'after' })
  if (mark.messageId) await deleteDiscordMessage(party.channelId, mark.messageId).catch(() => {})
  return { party: updated!, note: `${partyCharacter(party, mark.userId)} ${MARK_LABELS[mark.kind]} 기록을 지웠어요.` }
}

// 화면을 연 사람이 함께 들어가 있는 다른 파티의 그 주 보스. 본인이 속한 파티만 이름을 보여 준다
async function viewerParties(party: PartyDoc, viewerId: string, week: string) {
  const { parties, weeks } = await useBotCollections()
  const mine = await parties.find({ '_id': { $ne: party._id }, 'members.userId': viewerId }, { projection: { name: 1 } }).toArray()
  if (!mine.length) return []
  const docs = await weeks.find({ partyId: { $in: mine.map(p => p._id) }, week }).toArray()
  return mine.map((p) => {
    const found = docs.find(d => d.partyId.equals(p._id) && d.confirmed !== null)
    return { name: p.name, label: found ? bossLabel(found) : null, cells: found ? partyBossCells(week, found.confirmed!, found.offset ?? 0) : [] }
  })
}

// 파티장 화면(웹)에 보여 줄 이번 주 상태
export async function leaderState(party: PartyDoc, doc: WeekDoc, viewerId: string, note = ''): Promise<PartyLeadResponse> {
  const { availability } = await useBotCollections()
  const [submitted, conflicts, boss, others] = await Promise.all([
    availability.find({ userId: { $in: party.members.map(m => m.userId) }, week: doc.week }, { projection: { userId: 1, slots: 1, hourly: 1 } }).toArray(),
    weekConflicts(party, doc.week),
    leaderBossWeek(party, doc),
    viewerParties(party, viewerId, doc.week),
  ])
  // 이번 주만 일부 요일을 받을 때는 그 전 요일에 적어 둔 시간을 빼고 보여 준다
  const firstSlot = (doc.custom?.fromDay ?? 0) * partyGrid(doc.week).perDay
  const slotsOf = new Map(submitted.map(d => [d.userId, availabilitySlots(d, doc.week).filter(slot => slot >= firstSlot)]))
  return {
    week: doc.week,
    partyName: party.name,
    note,
    phase: doc.phase,
    members: party.members.map(m => ({ id: m.userId, character: m.character, submitted: slotsOf.has(m.userId), voted: doc.votes[m.userId] !== undefined, slots: slotsOf.get(m.userId) ?? null, late: markCount(party, m.userId, 'late'), absent: markCount(party, m.userId, 'absent') })),
    marks: (party.marks ?? []).slice(-MARKS_SHOWN).reverse().map(m => ({ id: m.id, character: partyCharacter(party, m.userId), kind: m.kind, at: m.at.toISOString() })),
    candidates: weekRanking(party, doc).map(c => ({ slot: c.slot, label: slotLabel(doc.week, c.slot), votes: c.votes, missing: c.missing, conflict: slotClashes(conflicts, doc.week, c.slot), clash: others.find(o => partyBossCells(doc.week, c.slot).some(cell => o.cells.includes(cell)))?.name ?? null })),
    others: others.map(o => ({ name: o.name, label: o.label })),
    confirmed: doc.confirmed === null ? null : { slot: doc.confirmed, label: bossLabel(doc) },
    boss: boss ? { week: boss.week, slot: boss.confirmed!, offset: boss.offset ?? 0, label: bossLabel(boss) } : null,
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

async function actOnWeek(party: PartyDoc, doc: WeekDoc, { action, step, slot, offset = 0, deadline, fromDay }: PartyLeadAction): Promise<{ doc: WeekDoc, note: string }> {
  const bad = (message: string) => createError({ statusCode: 400, message })
  // 잡담에서 정한 시간으로 옮기기: 투표 후보가 아니어도 그 주의 남은 시간이면 된다. 바뀐 시간을 공지하고 30분 전 알림도 새 시간에 맞춘다
  if (action === 'move') {
    if (doc.confirmed === null) throw bad('아직 확정된 보스 시간이 없어요.')
    if (!partyStartSlots(doc.week).includes(slot!) || !partyGrid(doc.week).offsets.includes(offset)) throw bad('시간을 골라 주세요.')
    if (slot === doc.confirmed && offset === (doc.offset ?? 0)) throw bad('지금 보스 시간과 같아요.')
    if (slotStart(doc.week, slot!).getTime() + offset * 60 * 1000 <= Date.now()) throw bad('이미 지난 시간이에요.')
    if (slotClashes(await weekConflicts(party, doc.week), doc.week, slot!, offset)) throw bad('파티원의 다른 일정과 겹치는 시간이에요.')
    const moved = await confirmWeek(party, doc, slot!, offset)
    return { doc: moved, note: `보스 시간을 옮기고 채널에 공지했어요 · ${bossLabel(moved)}` }
  }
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
    if (slot === undefined || !doc.candidates.some(c => c.slot === slot) || slotClashes(await weekConflicts(party, doc.week), doc.week, slot)) throw bad('고를 수 없는 시간이에요.')
    return { doc: await confirmWeek(party, doc, slot), note: `${slotLabel(doc.week, slot)}로 확정하고 채널에 공지했어요.` }
  }
  throw bad('없는 동작이에요.')
}

// 채널의 "결과 보고 확정" 버튼: 투표 결과를 보고 그 자리에서 고른다. 파티원의 다른 일정과 겹치는 시간은 고를 수 없다
async function confirmPanel(party: PartyDoc, doc: WeekDoc) {
  const conflicts = await weekConflicts(party, doc.week)
  const ranking = weekRanking(party, doc)
  const lines = ranking.map((c, i) => `${i + 1}위 · **${slotLabel(doc.week, c.slot)}** · ${c.votes}표${c.missing ? ' · 한 명 안 됨' : ''}${slotClashes(conflicts, doc.week, c.slot) ? ' · 파티원 일정과 겹쳐요' : ''}`)
  const picks = ranking.map(c => ({ type: 2, style: c.slot === doc.confirmed ? 3 : 1, label: slotLabel(doc.week, c.slot), custom_id: `lead:pick:${c.slot}:${doc.week}`, disabled: slotClashes(conflicts, doc.week, c.slot) }))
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
