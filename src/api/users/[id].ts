import { users } from './_store';

export function GET(c: any) {
  const user = users.find(u => u.id === c.req.param('id'));
  if (!user)
    return c.json({ error: 'Not found' }, 404);
  return c.json(user);
}

export function DELETE(c: any) {
  const idx = users.findIndex(u => u.id === c.req.param('id'));
  if (idx === -1)
    return c.json({ error: 'Not found' }, 404);
  users.splice(idx, 1);
  return c.json({ ok: true });
}
