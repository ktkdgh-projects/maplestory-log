import { ObjectId } from 'mongodb'

// 조각을 쓴 기록(헥사 강화 등). 메소는 움직이지 않고 안 판 조각에서만 뺀다
export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  const input = parseFragmentUse(await readBody(event))

  const { fragmentUses } = await useCollections()
  await assertLedgerRoom(fragmentUses, user._id)
  const _id = new ObjectId()
  await fragmentUses.insertOne({ ...input, _id, userId: user._id, createdAt: new Date() })
  return { id: _id.toHexString() }
})
