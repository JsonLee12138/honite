import type { Context } from 'hono'

const users = [
  { id: 1, name: 'Alice' },
  { id: 2, name: 'Bob' },
]

export function GET(c: Context) {
  const id = Number(c.req.param('id'))
  const user = users.find(u => u.id === id)
  if (!user) return c.json({ error: 'User not found' }, 404)
  return c.json(user)
}
