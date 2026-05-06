import type { Context } from 'hono'

export function GET(c: Context) {
  return c.json({ message: 'Hello from file-system API routing!' })
}

export function POST(c: Context) {
  return c.json({ message: 'Hello POST' })
}
