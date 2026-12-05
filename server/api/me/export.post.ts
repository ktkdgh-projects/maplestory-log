import type { BossDifficulty } from '#shared/data/bosses'
import { DIFFICULTY_LABELS, findBoss } from '#shared/data/bosses'
import { dropSaleNet } from '#shared/calc/meso'

const CSV_TABLES = ['hunts', 'sales', 'clears', 'items', 'enhance'] as const
type CsvTable = typeof CSV_TABLES[number]

function csvCell(value: unknown): string {
  // 엑셀이 =·+·-·@로 시작하는 글을 수식으로 실행하지 않게 글자 칸만 앞에 '를 붙인다. 숫자 칸(음수)은 그대로 둔다
  const raw = value == null ? '' : value instanceof Date ? value.toISOString() : String(value)
  const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function toCsv(header: string[], rows: unknown[][]): string {
  // 엑셀이 한글을 깨뜨리지 않게 BOM을 붙인다
  return `﻿${[header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n')}\r\n`
}

export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  await rateLimit(event, 'export', 10, 60)
  const body = await readBody<{ apiKey?: unknown, format?: unknown, table?: unknown }>(event)
  assertSameKey(user, body?.apiKey)
  const format = body?.format === 'csv' ? 'csv' : 'json'
  const table = CSV_TABLES.includes(body?.table as CsvTable) ? body!.table as CsvTable : null
  if (format === 'csv' && !table) throw createError({ statusCode: 400, message: '내보낼 표를 골라 주세요.' })

  const { hunts, dropSales, bossRosters, bossClears, itemSheets, itemRows, ledgerSettings, guideSettings, enhanceEvents, memos, mesoEntries } = await useCollections()
  const userId = user._id
  const [huntDocs, saleDocs, roster, clearDocs, sheetDocs, rowDocs, settings, enhanceDocs, memoDocs, entryDocs, guides] = await Promise.all([
    hunts.find({ userId }).sort({ date: 1, createdAt: 1 }).toArray(),
    dropSales.find({ userId }).sort({ date: 1, createdAt: 1 }).toArray(),
    bossRosters.findOne({ userId }),
    bossClears.find({ userId }).sort({ date: 1, createdAt: 1 }).toArray(),
    itemSheets.find({ userId }).sort({ order: 1 }).toArray(),
    itemRows.find({ userId }).sort({ order: 1 }).toArray(),
    ledgerSettings.findOne({ _id: userId }),
    enhanceEvents.find({ userId }).sort({ at: 1 }).toArray(),
    memos.find({ userId }).sort({ createdAt: 1 }).toArray(),
    mesoEntries.find({ userId }).sort({ date: 1, createdAt: 1 }).toArray(),
    guideSettings.findOne({ _id: userId }),
  ])
  const sheetOf = new Map(sheetDocs.map(s => [s._id.toHexString(), s]))
  const references = await rowReferences(userId, sheetDocs, rowDocs, mvpTimeline(user))
  const date = kstToday()

  if (format === 'json') {
    setResponseHeaders(event, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="maplelog-${date}.json"`,
    })
    return {
      exportedAt: new Date().toISOString(),
      account: { createdAt: user.createdAt, consentAt: user.consentAt, mainOcid: user.mainOcid },
      ledger: {
        settings: settings ? { feeRate: settings.feeRate, balanceDate: settings.balanceDate, balance: settings.balance } : null,
        hunts: huntDocs.map(toHuntEntry),
        sales: saleDocs.map(toDropSale),
        roster: roster?.characters ?? [],
        clears: clearDocs.map(toBossClear),
        entries: entryDocs.map(toMesoEntry),
      },
      items: sheetDocs.map(s => toItemSheet(s, rowDocs, references, new Map())),
      enhance: enhanceDocs.map(({ userId: _u, _id, ...e }) => e),
      memos: memoDocs.map(toMemo),
      guides: { meister: guides?.meister ?? null, jobTraits: guides?.jobTraits ?? {} },
    }
  }

  const csv = {
    hunts: () => toCsv(
      ['날짜', '메소', '사냥 시간(분)', '조각', '주흔', '메모'],
      huntDocs.map(h => [h.date, h.meso, h.minutes, h.fragments, h.traces, h.memo]),
    ),
    sales: () => toCsv(
      ['날짜', '재료', '개수', '개당 가격', '수수료', '받은 메소'],
      saleDocs.map(s => [s.date, s.item === 'fragments' ? '솔 에르다 조각' : s.item, s.count, s.unitPrice, s.fee, dropSaleNet(s)]),
    ),
    clears: () => toCsv(
      ['날짜', '주기', '캐릭터', '보스', '난이도', '파티', '결정석 메소', '물욕템(이름:판매가:수수료)'],
      clearDocs.map(c => [c.date, c.period, c.name, findBoss(c.bossId)?.name ?? c.bossId, DIFFICULTY_LABELS[c.difficulty as BossDifficulty] ?? c.difficulty, c.party, c.meso, (c.loot ?? []).map(l => `${l.item}:${l.price}:${l.fee}`).join(' / ')]),
    ),
    items: () => toCsv(
      ['시트', '부위', '장비', '구매', '구매일', '작·추옵', '작·추옵 적은 날', '스타포스', '스타포스 적은 날', '잠재', '잠재 적은 날', '판매', '판매일', '수수료', '가계부 미반영', '줄 제외', '메모'],
      rowDocs.map((r) => {
        const sheet = sheetOf.get(r.sheetId.toHexString())
        return [sheet?.title ?? '', r.part, r.name, r.buy, r.buyDate, r.scroll ?? 0, r.scrollDate, r.starforce ?? 0, r.starforceDate, r.potential ?? 0, r.potentialDate, r.sell, r.sellDate, r.sellFee ?? '', sheet?.excluded ? 'Y' : '', r.excluded ? 'Y' : '', r.memo]
      }),
    ),
    enhance: () => toCsv(
      ['시각', '종류', '캐릭터', '장비', '성공', '파괴', '이전 별', '이후 별', '도구', '등급', '잠재', '에디셔널'],
      enhanceDocs.map(e => [e.at, e.kind, e.character, e.item, e.success ? 'Y' : '', e.destroyed ? 'Y' : '', e.beforeStar, e.afterStar, e.tool, e.grade, e.options.join(' / '), e.addOptions.join(' / ')]),
    ),
  }[table!]()

  setResponseHeaders(event, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="maplelog-${table}-${date}.csv"`,
  })
  return csv
})
