import type { CashGoalResponse } from '#shared/types'

// 환전 목표와, 메소 판매·구매 기록(끝나는 날까지). 진행은 화면에서 이 기록으로 세고, 시작 전 기록은 골라서 넣을 수 있게 같이 내려 준다. 목표가 없으면 최근 기록만
const RECENT = 100
export default defineEventHandler(async (event): Promise<CashGoalResponse> => {
  const user = requireUser(event)
  const { ledgerSettings, mesoEntries } = await useCollections()
  const goal = (await ledgerSettings.findOne({ _id: user._id }, { projection: { cashGoal: 1 } }))?.cashGoal ?? null
  const docs = await mesoEntries
    .find({ userId: user._id, type: { $in: ['meso-sell', 'meso-buy'] }, ...(goal && { date: { $lte: goal.to } }), cash: { $gt: 0 } })
    .sort({ date: -1, createdAt: -1 })
    .limit(goal ? 0 : RECENT)
    .toArray()
  return {
    goal,
    entries: docs.map(d => ({ id: d._id.toHexString(), date: d.date, type: d.type as 'meso-sell' | 'meso-buy', amount: d.amount, cash: d.cash! })),
  }
})
