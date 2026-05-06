import { users } from './_store'

export const GET = (c: any) => c.json(users)
export const POST = async (c: any) => {
  const body = await c.req.json()
  const user = { id: String(users.length + 1), ...body }
  users.push(user)
  return c.json(user, 201)
}
