import type { PartyLeadAction, PartyLeadResponse, PartySplitInfo, PartyTimeResponse } from '#shared/types'
import { PARTY_HOURLY_FROM, partySlot } from '#shared/data/party'
import { bossLabel, partyCycleWeek, slotLabel } from '../utils/discord/week'

// 로컬에서 레다봇 화면을 보는 미리보기: /party/lead?p=preview 처럼 열면 가짜 파티로 답한다
// 디스코드 로그인도 DB도 거치지 않고, 누른 것은 서버를 끄면 사라진다. 배포한 곳에서는 돌지 않는다
const PREVIEW = 'preview'
const MEMBERS = [{ id: '1', character: '레다' }, { id: '2', character: '하늘' }, { id: '3', character: '바다' }]
// 1시간 칸 화면을 볼 수 있게, 아직 예전 방식인 주라면 새 방식이 시작되는 주를 보여 준다
const previewWeek = () => (partyCycleWeek() < PARTY_HOURLY_FROM ? PARTY_HOURLY_FROM : partyCycleWeek())

interface PreviewState { week: string, lead: PartyLeadResponse, slots: number[], saved: boolean, nextMark: number }
let state: PreviewState | null = null

function freshState(): PreviewState {
  const week = previewWeek()
  const slotOf = (day: number, hour: number) => partySlot(week, day, hour)
  const candidates = [slotOf(2, 20), slotOf(1, 21), slotOf(3, 20), slotOf(2, 22)]
  const confirmed = candidates[0]!
  const evening = [0, 1, 2, 3].flatMap(d => [20, 21, 22, 23].map(hour => slotOf(d, hour)))
  return {
    week,
    slots: evening,
    saved: true,
    nextMark: 1,
    lead: {
      week,
      partyName: '미리보기 파티',
      note: '',
      phase: 'confirmed',
      members: MEMBERS.map((m, i) => ({ ...m, submitted: i < 2, voted: i < 2, slots: i < 2 ? evening : null, late: 0, absent: 0 })),
      marks: [],
      candidates: candidates.map((slot, i) => ({ slot, label: slotLabel(week, slot), votes: i === 0 ? 2 : 0, missing: 0, conflict: i === 3, clash: i === 3 ? 'B팀' : null })),
      others: [{ name: 'B팀', label: slotLabel(week, candidates[3]!) }, { name: 'C팀', label: null }],
      confirmed: { slot: confirmed, label: slotLabel(week, confirmed) },
      boss: { week, slot: confirmed, offset: 0, label: slotLabel(week, confirmed) },
      steps: [
        { key: 'announce', label: '시간 적기 알림', at: new Date(Date.now() - 3 * 86_400_000).toISOString(), done: true },
        { key: 'remindSubmit', label: '미제출자 태그', at: new Date(Date.now() - 86_400_000).toISOString(), done: true },
        { key: 'startVote', label: '마감하고 투표 시작', at: new Date(Date.now() - 80_000_000).toISOString(), done: true },
        { key: 'askConfirm', label: '투표 마감', at: new Date(Date.now() - 70_000_000).toISOString(), done: true },
        { key: 'autoConfirm', label: '자동 확정', at: new Date(Date.now() - 60_000_000).toISOString(), done: true },
        { key: 'notice', label: '보스 시간 공지', at: new Date(Date.now() - 50_000_000).toISOString(), done: true },
        { key: 'remindBoss', label: '30분 전 알림', at: null, done: false },
      ],
      changeOpen: false,
      customFromDay: null,
    },
  }
}

function leadAct(s: PreviewState, body: Partial<PartyLeadAction>): PartyLeadResponse {
  const lead = s.lead
  const boss = (slot: number, offset: number) => {
    const label = bossLabel({ week: s.week, confirmed: slot, offset })
    lead.confirmed = { slot, label }
    lead.boss = { week: s.week, slot, offset, label }
    return label
  }
  if ((body.action === 'pick' || body.action === 'move') && typeof body.slot === 'number') {
    lead.note = `보스 시간을 ${body.action === 'move' ? '옮겼어요' : '확정했어요'} · ${boss(body.slot, body.action === 'move' ? body.offset ?? 0 : 0)} (미리보기)`
  }
  else if (body.action === 'mark') {
    const member = lead.members.find(m => m.id === body.memberId)
    if (member && body.kind) {
      member[body.kind]++
      lead.marks = [{ id: String(s.nextMark++), character: member.character, kind: body.kind, at: new Date().toISOString() }, ...lead.marks]
      lead.note = `${member.character} ${body.kind === 'late' ? '지각' : '미참여'} 기록을 적었어요. (미리보기)`
    }
  }
  else if (body.action === 'unmark') {
    const mark = lead.marks.find(m => m.id === body.markId)
    const member = lead.members.find(m => m.character === mark?.character)
    if (mark && member) {
      member[mark.kind]--
      lead.marks = lead.marks.filter(m => m !== mark)
      lead.note = `${member.character} 기록을 지웠어요. (미리보기)`
    }
  }
  else {
    lead.note = '미리보기에서는 채널에 올리지 않아요.'
  }
  return lead
}

export default defineEventHandler(async (event) => {
  if (!import.meta.dev) return
  const page = event.path.match(/^\/api\/discord\/(lead|time|split)(?:\?|$)/)?.[1]
  if (!page) return
  const read = event.method === 'GET'
  const body = read ? null : await readBody<Record<string, unknown>>(event)
  if ((read ? getQuery(event).p : body?.p) !== PREVIEW) return

  // 주가 바뀌면 처음 상태로 돌아간다
  if (state?.week !== previewWeek()) state = freshState()
  const s = state
  if (page === 'lead') {
    if (read) return { ...s.lead, note: '' }
    return leadAct(s, body as Partial<PartyLeadAction>)
  }
  if (page === 'split') {
    return read ? { partyName: s.lead.partyName, me: MEMBERS[0]!.id, leader: true, members: MEMBERS } satisfies PartySplitInfo : { ok: true }
  }
  if (!read && Array.isArray(body?.slots)) {
    s.slots = (body.slots as number[]).slice().sort((a, b) => a - b)
    s.saved = true
  }
  return {
    week: s.week,
    fromDay: 0,
    partyName: s.lead.partyName,
    slots: s.slots,
    saved: s.saved,
    lastWeekSlots: s.slots,
    closed: false,
    leader: true,
    members: MEMBERS.map((m, i) => ({ character: m.character, me: i === 0, submitted: i < 2 })),
  } satisfies PartyTimeResponse
})
