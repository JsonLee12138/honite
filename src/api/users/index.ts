import type { Context } from 'hono'

const users = [
  { id: 1, name: 'Alice' },
  { id: 2, name: 'Bob' },
]

export function GET(c: Context) {
  return c.json(users)
}

export async function POST(c: Context) {
  const body = await c.req.json()
  const newUser = { id: users.length + 1, ...body }
  users.push(newUser)
  return c.json(newUser, 201)
}
