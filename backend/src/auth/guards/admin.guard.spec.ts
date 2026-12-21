import { AdminGuard, trainerMayAccess } from './admin.guard';

const ctx = (user: any, method: string, url: string) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ user, method, originalUrl: url }) }) }) as any;

describe('AdminGuard', () => {
  const guard = new AdminGuard();
  const owner = { type: 'admin', role: 'ADMIN' };
  const trainer = { type: 'admin', role: 'MODERATOR' };

  it('owner may do everything', () => {
    expect(guard.canActivate(ctx(owner, 'GET', '/api/analytics/stats'))).toBe(true);
    expect(guard.canActivate(ctx(owner, 'POST', '/api/admin/staff'))).toBe(true);
  });

  it('trainer: only the clients cabinet', () => {
    expect(trainerMayAccess('GET', '/api/admin/clients')).toBe(true);
    expect(trainerMayAccess('PATCH', '/api/admin/clients/abc/name')).toBe(true);
    expect(trainerMayAccess('POST', '/api/admin/client-passes/abc')).toBe(true);
    expect(trainerMayAccess('GET', '/api/admin/client-passes/overview')).toBe(true);
    expect(trainerMayAccess('GET', '/api/admin/users?search=anna')).toBe(true);
  });

  it('trainer: everything else is closed', () => {
    for (const [m, u] of [
      ['GET', '/api/analytics/stats'],
      ['GET', '/api/admin/staff'],
      ['POST', '/api/admin/users'],
      ['GET', '/api/admin/users/abc/views'],
      ['GET', '/api/admin/workouts'],
      ['POST', '/api/admin/broadcast'],
      ['POST', '/api/upload'],
      ['GET', '/api/admin/clientsx'],
    ]) {
      expect(() => guard.canActivate(ctx(trainer, m, u))).toThrow();
    }
  });

  it('telegram users are never admins', () => {
    expect(() => guard.canActivate(ctx({ type: 'user' }, 'GET', '/api/admin/clients'))).toThrow();
  });
});
