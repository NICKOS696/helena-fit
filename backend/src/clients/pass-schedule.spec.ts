import { buildSchedule, summarize, freezeAllowedAt, todayIso, isIsoDate } from './pass-schedule';

// декабрь 2026: 1 — вторник. Вт/чт/сб = 2/4/6
const pass = (over: any = {}) => ({
  id: 'p1', total: 12, startDate: '2026-12-01', days: [2, 4, 6], freezes: 2, ...over,
});

describe('pass schedule', () => {
  it('12 sessions on tue/thu/sat from Dec 1 end on Dec 26', () => {
    const s = buildSchedule([pass()], {}, '2026-12-21');
    expect(s).toHaveLength(12);
    expect(s[0].date).toBe('2026-12-01');
    expect(s[11].date).toBe('2026-12-26');
    expect(s.filter((x) => x.st === 'done')).toHaveLength(9);
    expect(s.filter((x) => x.st === 'plan')).toHaveLength(3);
  });

  it('a freeze is not a session and moves the end', () => {
    const s = summarize([pass()], { '2026-12-15': 'FROZEN' }, '2026-12-21');
    expect(s.sessions).toHaveLength(13);
    expect(s.end).toBe('2026-12-29');
    expect(s.freezesLeft).toBe(1);
    expect(s.left).toBe(4);
    expect(s.done + s.left).toBe(12);
  });

  it('gym day off: not a session, no freeze spent, end moves', () => {
    const s = summarize([pass()], { '2026-12-15': 'OFF', '2026-12-24': 'OFF' }, '2026-12-21');
    expect(s.sessions.filter((x) => x.st === 'off')).toHaveLength(2);
    expect(s.freezesLeft).toBe(2);
    expect(s.end).toBe('2026-12-31');
    expect(s.done + s.left).toBe(12);
  });

  it('trainer gift freeze does not spend a freeze; missed burns a session', () => {
    const s = summarize([pass()], { '2026-12-15': 'GIFT', '2026-12-17': 'MISSED' }, '2026-12-21');
    expect(s.freezesLeft).toBe(2);
    expect(s.end).toBe('2026-12-29');
    expect(s.sessions.find((x) => x.date === '2026-12-17')!.st).toBe('missed');
    expect(s.done).toBe(8);
  });

  it('today is still ahead; next pass starts after the previous one', () => {
    const s = summarize(
      [pass(), pass({ id: 'p2', total: 8, startDate: '2026-12-20', days: [2, 6] })],
      {},
      '2026-12-22',
    );
    expect(s.next).toBe('2026-12-22');
    expect(s.currentPassId).toBe('p1');
    const second = s.sessions.filter((x) => x.passId === 'p2');
    expect(second).toHaveLength(8);
    expect(second[0].date).toBe('2026-12-29');
    expect(s.total).toBe(20);
  });

  it('finished pass: nothing left, no pass at all: empty', () => {
    const s = summarize([pass({ total: 8 })], {}, '2027-01-10');
    expect(s.left).toBe(0);
    expect(s.next).toBeNull();
    expect(s.done).toBe(8);
    expect(summarize([], {}, '2027-01-10').hasPass).toBe(false);
  });

  it('freeze deadline: 2 hours before when time is known, else the day before', () => {
    // тренировка 22.12 в 10:00 по Ташкенту = 05:00 UTC, крайний срок 03:00 UTC
    expect(freezeAllowedAt('2026-12-22', '10:00', new Date('2026-12-22T02:59:00Z'))).toBe(true);
    expect(freezeAllowedAt('2026-12-22', '10:00', new Date('2026-12-22T03:01:00Z'))).toBe(false);
    // 21.12 23:30 Ташкента = 18:30 UTC — ещё можно; 22.12 00:30 Ташкента — уже нет
    expect(freezeAllowedAt('2026-12-22', null, new Date('2026-12-21T18:30:00Z'))).toBe(true);
    expect(freezeAllowedAt('2026-12-22', null, new Date('2026-12-21T19:30:00Z'))).toBe(false);
  });

  it('dates', () => {
    expect(todayIso(new Date('2026-12-21T20:00:00Z'))).toBe('2026-12-22');
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-12-01')).toBe(true);
  });
});
