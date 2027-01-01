import type { Db, ObjectId } from 'mongodb'
import type { PartyMarkKind, PartyWeekPhase, PartyWeekStep } from '#shared/types'
import { getMongoClient } from '../mongo'

// 레다봇 데이터는 메이플로그 DB와 섞이지 않게 같은 클러스터의 다른 데이터베이스에 둔다
const BOT_DB_NAME = 'leda'

export interface PartyMember {
  userId: string
  character: string
  joinedAt: Date
}

// 파티장이 적은 지각·미참여 한 건. messageId는 채널에 올린 기록 메시지(지우면 같이 지운다)
export interface PartyMark {
  id: string
  userId: string
  kind: PartyMarkKind
  at: Date
  messageId: string | null
}

export interface PartyDoc {
  _id: ObjectId
  guildId: string
  channelId: string
  name: string
  leaderId: string
  members: PartyMember[]
  // 채널에 고정해 둔 명단 메시지
  rosterMessageId?: string | null
  // 채널 권한으로 명단을 마지막으로 맞춘 시각
  rosterSyncedAt?: Date
  marks?: PartyMark[]
  createdAt: Date
  updatedAt: Date
}

// 사람의 시간은 하나라서 파티가 아니라 사람 + 주로 저장한다. slots는 그 주의 칸 번호(shared/data/party)
export interface AvailabilityDoc {
  _id: ObjectId
  userId: string
  week: string
  slots: number[]
  // 1시간 칸 번호로 저장했으면 true. 없으면 2시간 칸 번호다
  hourly?: boolean
  updatedAt: Date
}

// 한 주가 지나가는 단계. 정해진 시각에 차례로 돌고, 파티장이 손으로 먼저 돌릴 수도 있다
export type WeekStep = PartyWeekStep

// missing은 그 시간이 안 되는 제출자 수(0이면 모두 가능)
export interface WeekCandidate { slot: number, missing: number }

interface WeekChange {
  requesterId: string
  reason: string
  options: number[]
  // 후보 칸 → 가능하다고 누른 사람
  ok: Record<string, string[]>
}

// 그 주에 채널에 올린 메시지의 종류. 단계가 넘어가면 끝난 종류를 지운다
export type WeekPostKind = 'announce' | 'remindSubmit' | 'empty' | 'vote' | 'askConfirm' | 'notice' | 'remindBoss' | 'change'

export interface WeekDoc {
  _id: ObjectId
  partyId: ObjectId
  week: string
  phase: PartyWeekPhase
  candidates: WeekCandidate[]
  // 사람 → 고른 후보 칸
  votes: Record<string, number>
  voteMessageId: string | null
  confirmed: number | null
  // 확정한 칸 안에서 몇 분 뒤에 시작하는지. 없으면 정각
  offset?: number
  done: Partial<Record<WeekStep, Date>>
  // 그 주만 다르게 잡은 일정: 단계 시각을 바꾸고, fromDay(목=0)부터의 요일만 받는다
  custom: { steps: Partial<Record<WeekStep, Date>>, fromDay: number } | null
  change: WeekChange | null
  // 이 기능 전에 만든 주에는 없다
  posts?: { id: string, kind: WeekPostKind }[]
  // 이 주를 고치는 중이면 시작한 시각(withWeekLock)
  lockedAt?: Date | null
  updatedAt: Date
}

interface SplitDoc {
  _id: ObjectId
  partyId: ObjectId
  sale: number
  cost: number
  sellerId: string
  payerId: string
  feeRate: number
  memberIds: string[]
  // 채널에 올린 결과 메시지. 하루 뒤 지우고 null로 바꾼다
  channelId: string
  messageId: string | null
  createdBy: string
  createdAt: Date
}

interface BotRateLimitDoc {
  _id: string
  count: number
  expireAt: Date
}

const globalForBot = globalThis as typeof globalThis & { __botIndexes?: Promise<void> }

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection('parties').createIndexes([
      { key: { channelId: 1 }, unique: true },
      // 파티원이 들어간 다른 파티 찾기, 웹 화면 로그인 확인
      { key: { 'members.userId': 1 } },
    ]),
    db.collection('availability').createIndexes([
      { key: { userId: 1, week: 1 }, unique: true },
    ]),
    db.collection('weeks').createIndexes([
      { key: { partyId: 1, week: 1 }, unique: true },
    ]),
    // 정기 호출이 하루 지난 분배금 결과만 찾는다
    db.collection('splits').createIndexes([
      { key: { createdAt: 1 }, partialFilterExpression: { messageId: { $type: 'string' } } },
    ]),
    db.collection('rateLimits').createIndexes([
      { key: { expireAt: 1 }, expireAfterSeconds: 0 },
    ]),
  ])
}

export async function useBotCollections() {
  const db = (await getMongoClient()).db(BOT_DB_NAME)
  globalForBot.__botIndexes ??= ensureIndexes(db).catch((error) => {
    globalForBot.__botIndexes = undefined
    console.error('[leda] 인덱스 확인 실패', String(error?.message ?? error))
  })
  return {
    parties: db.collection<PartyDoc>('parties'),
    availability: db.collection<AvailabilityDoc>('availability'),
    weeks: db.collection<WeekDoc>('weeks'),
    splits: db.collection<SplitDoc>('splits'),
    rateLimits: db.collection<BotRateLimitDoc>('rateLimits'),
  }
}

// 개인 링크가 새도 마구 두드리지 못하게 사람마다 센다
export async function botRateLimit(bucket: string, userId: string, limit: number, windowSec: number) {
  const windowStart = Math.floor(Date.now() / 1000 / windowSec) * windowSec
  const { rateLimits } = await useBotCollections()
  const doc = await rateLimits.findOneAndUpdate(
    { _id: `${bucket}:${userId}:${windowStart}` },
    { $inc: { count: 1 }, $setOnInsert: { expireAt: new Date((windowStart + windowSec) * 1000) } },
    { upsert: true, returnDocument: 'after' },
  )
  if ((doc?.count ?? 0) > limit) throw createError({ statusCode: 429, message: '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.' })
}
