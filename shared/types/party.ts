export type PartyWeekStep = 'announce' | 'remindSubmit' | 'startVote' | 'askConfirm' | 'autoConfirm' | 'notice' | 'remindBoss'
// 시간 모으기 → 투표 → 투표 마감(파티장 확정 기다림) → 확정
export type PartyWeekPhase = 'collect' | 'vote' | 'decide' | 'confirmed'

export type PartyMarkKind = 'late' | 'absent'

// 파티장 화면에서 누르는 동작: 단계를 지금 돌리기, 보스 시간 확정, 이번 주만 다른 일정으로 다시 시작, 확정한 보스 시간 옮기기, 지각·미참여 적기와 지우기
export interface PartyLeadAction {
  action: 'run' | 'pick' | 'custom' | 'move' | 'mark' | 'unmark'
  step?: PartyWeekStep
  slot?: number
  // move: 옮길 보스가 있는 주(월~수에는 지난 목요일 주일 수 있다)와 칸 안에서 시작하는 분
  week?: string
  offset?: number
  // mark: 누구에게 무엇을 적는지, unmark: 지울 기록
  memberId?: string
  kind?: PartyMarkKind
  markId?: string
  // custom: 시간 적기 마감 시각(ISO)과 받을 첫 요일(목=0)
  deadline?: string
  fromDay?: number
}

export interface PartyLeadResponse {
  week: string
  partyName: string
  // 방금 한 동작의 결과
  note: string
  phase: PartyWeekPhase
  // slots는 그 사람이 적어 낸 시간, 안 냈으면 null
  members: { id: string, character: string, submitted: boolean, voted: boolean, slots: number[] | null, late: number, absent: number }[]
  // 최근에 적은 지각·미참여(새것부터)
  marks: { id: string, character: string, kind: PartyMarkKind, at: string }[]
  // 표가 많은 순서
  // clash는 이 시간에 보스가 잡힌 내 다른 파티 이름(없으면 null)
  candidates: { slot: number, label: string, votes: number, missing: number, conflict: boolean, clash: string | null }[]
  // 화면을 연 사람이 함께 들어가 있는 다른 파티의 이번 주 보스. 아직 안 정했으면 label이 null
  others: { name: string, label: string | null }[]
  confirmed: { slot: number, label: string } | null
  // 파티장이 옮길 수 있는 보스: 아직 안 끝난 지난 주 보스가 있으면 그것, 아니면 이번 주에 확정한 보스
  boss: { week: string, slot: number, offset: number, label: string } | null
  steps: { key: PartyWeekStep, label: string, at: string | null, done: boolean }[]
  changeOpen: boolean
  // 이번 주만 다르게 잡은 일정이면 받는 첫 요일(목=0), 아니면 null
  customFromDay: number | null
}

export interface PartySplitInfo {
  partyName: string
  // 화면을 연 사람. 처음에는 이 사람이 판 것으로 둔다
  me: string
  // 파티장이면 파티장 화면으로 가는 탭을 보여 준다
  leader: boolean
  members: { id: string, character: string }[]
}

export interface PartySplitRequest {
  sale: number
  cost: number
  feeRate: number
  sellerId: string
  payerId: string
  // 나누는 파티원
  memberIds: string[]
}

export interface PartyTimeResponse {
  week: string
  // 이 요일(목=0)부터만 적을 수 있다
  fromDay: number
  partyName: string
  slots: number[]
  saved: boolean
  lastWeekSlots: number[]
  // 투표가 시작돼서 더는 고칠 수 없다
  closed: boolean
  // 파티장이면 파티장 화면으로 가는 링크를 보여 준다
  leader: boolean
  members: { character: string, me: boolean, submitted: boolean }[]
}
