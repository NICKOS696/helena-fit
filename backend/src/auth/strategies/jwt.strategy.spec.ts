import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const admins: Record<string, any> = {
    a1: { id: 'a1', username: 'admin', role: 'ADMIN', isActive: true, tokenVersion: 2 },
    a2: { id: 'a2', username: 'off', role: 'MODERATOR', isActive: false, tokenVersion: 0 },
  };
  const prisma: any = { admin: { findUnique: async ({ where }: any) => admins[where.id] || null } };
  const config: any = { get: () => 'test-secret' };
  const s = new JwtStrategy(config, prisma);

  it('telegram user passes as before', async () => {
    const u = await s.validate({ method: 'POST' }, { sub: 'u1', telegramId: '1', type: 'user' });
    expect(u).toMatchObject({ id: 'u1', type: 'user' });
  });

  it('view pass is read-only', async () => {
    const p = { sub: 'u1', telegramId: '1', type: 'user', ro: true };
    await expect(s.validate({ method: 'GET' }, p)).resolves.toMatchObject({ id: 'u1' });
    await expect(s.validate({ method: 'POST' }, p)).rejects.toThrow();
    await expect(s.validate({ method: 'DELETE' }, p)).rejects.toThrow();
  });

  it('admin: active account with matching token version only', async () => {
    const ok = { sub: 'a1', type: 'admin', role: 'MODERATOR', tv: 2 };
    // роль берётся из базы, а не из токена
    await expect(s.validate({ method: 'GET' }, ok)).resolves.toMatchObject({ role: 'ADMIN' });
    await expect(s.validate({ method: 'GET' }, { ...ok, tv: 1 })).rejects.toThrow();
    await expect(s.validate({ method: 'GET' }, { sub: 'a2', type: 'admin', tv: 0 })).rejects.toThrow();
    await expect(s.validate({ method: 'GET' }, { sub: 'nope', type: 'admin' })).rejects.toThrow();
  });
});
