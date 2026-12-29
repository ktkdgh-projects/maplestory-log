import { DEFAULT_AUCTION_FEE } from '#shared/data/auction'
import { bossPeriod } from '#shared/data/bosses'

const TARGET_MAX = 1e11
// 목표 기간은 길어도 30년
const DAYS_MAX = 366 * 30
const INCLUDE_MAX = 100

// 환전 목표를 정하거나 고친다. body가 { goal: null }이면 목표를 없앤다(메소 판매 기록은 그대로)
export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  const body = await readBody<{ goal?: { target?: unknown, from?: unknown, to?: unknown, include?: unknown } | null }>(event)

  let cashGoal = null
  if (body?.goal) {
    const target = Number(body.goal.target)
    if (!Number.isSafeInteger(target) || target <= 0 || target > TARGET_MAX) throw createError({ statusCode: 400, message: '목표 금액을 적어 주세요.' })
    // 기간은 주 단위(목~수)로 맞춘다: 시작은 그 주 목요일, 끝은 그 주 수요일
    // 시작·끝 모두 앞날일 수 있어 오늘까지만 받는 parseDate를 쓰지 않는다
    const day = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && realDate(value) ? value : '')
    const [fromDay, toDay] = [day(body.goal.from), day(body.goal.to)]
    if (!fromDay || !toDay) throw createError({ statusCode: 400, message: '시작하는 주와 끝나는 주를 골라 주세요.' })
    const from = bossPeriod('weekly', fromDay)
    const to = addDays(bossPeriod('weekly', toDay), 6)
    if (to <= from) throw createError({ statusCode: 400, message: '끝나는 주는 시작하는 주보다 뒤여야 해요.' })
    if (to > addDays(from, DAYS_MAX)) throw createError({ statusCode: 400, message: '기간은 30년까지 정할 수 있어요.' })
    const include = Array.isArray(body.goal.include) ? body.goal.include.filter((id): id is string => typeof id === 'string' && /^[0-9a-f]{24}$/.test(id)).slice(0, INCLUDE_MAX) : []
    cashGoal = { target, from, to, ...(include.length && { include }) }
  }
  else if (body?.goal !== null) throw createError({ statusCode: 400, message: '목표를 적어 주세요.' })

  const { ledgerSettings } = await useCollections()
  await ledgerSettings.updateOne(
    { _id: user._id },
    { $set: { cashGoal, updatedAt: new Date() }, $setOnInsert: { feeRate: DEFAULT_AUCTION_FEE, balanceDate: null, balance: null } },
    { upsert: true },
  )
  return { ok: true }
})
