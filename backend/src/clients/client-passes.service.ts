import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  MarkKind,
  PassInput,
  freezeAllowedAt,
  isIsoDate,
  summarize,
  todayIso,
} from './pass-schedule';

const TRAINER_MARKS: MarkKind[] = ['FROZEN', 'GIFT', 'MISSED'];

export interface CreatePassInput {
  total: number;
  amount: number;
  paidAt: string;
  startDate: string;
  days: number[];
  time?: string | null;
  freezes?: number;
}

// Абонементы личных клиенток: оплаты вносит тренер, календарь считается на лету.
// К Payme и покупкам сборников отношения не имеет.
@Injectable()
export class ClientPassesService {
  constructor(private prisma: PrismaService) {}

  /**
   * Отметки клиентки + выходные зала. Выходной важнее личной отметки: если клиентка
   * заморозила день, а зал потом закрыли, её заморозка не тратится.
   */
  private marksMap(marks: { date: string; kind: string }[], daysOff: { date: string }[] = []) {
    const m: Record<string, MarkKind> = {};
    for (const x of marks) m[x.date] = x.kind as MarkKind;
    for (const d of daysOff) m[d.date] = 'OFF';
    return m;
  }

  private async load(clientId: string) {
    const [passes, marks, daysOff] = await Promise.all([
      this.prisma.clientPass.findMany({ where: { clientId } }),
      this.prisma.clientSessionMark.findMany({ where: { clientId } }),
      this.prisma.gymDayOff.findMany(),
    ]);
    return { passes, marks: this.marksMap(marks, daysOff) };
  }

  private view(passes: any[], marks: Record<string, MarkKind>, now = new Date()) {
    const s = summarize(passes as PassInput[], marks, todayIso(now));
    return {
      ...s,
      today: todayIso(now),
      passes: [...passes]
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
        .map((p) => ({
          id: p.id,
          total: p.total,
          amount: p.amount,
          paidAt: p.paidAt,
          startDate: p.startDate,
          days: p.days,
          time: p.time,
          freezes: p.freezes,
        })),
    };
  }

  // ===== Клиентка =====

  private async myProfile(userId: string) {
    const profile = await this.prisma.clientProfile.findUnique({
      where: { userId },
    });
    if (!profile || profile.status !== 'ACTIVE') {
      throw new NotFoundException('Клиентский доступ не открыт');
    }
    return profile;
  }

  async getMyPass(userId: string) {
    const profile = await this.myProfile(userId);
    const { passes, marks } = await this.load(profile.id);
    return this.view(passes, marks);
  }

  /** Клиентка замораживает свою будущую тренировку */
  async freezeMyDay(userId: string, date: string) {
    if (!isIsoDate(date)) throw new BadRequestException('Неверная дата');
    const profile = await this.myProfile(userId);
    // Проверка лимита и запись идут в одной транзакции под блокировкой строки клиентки:
    // два одновременных запроса на разные дни не смогут оба пройти проверку.
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM client_profiles WHERE id = ${profile.id} FOR UPDATE`;
      const [passes, markRows, daysOff] = await Promise.all([
        tx.clientPass.findMany({ where: { clientId: profile.id } }),
        tx.clientSessionMark.findMany({ where: { clientId: profile.id } }),
        tx.gymDayOff.findMany(),
      ]);
      const marks = this.marksMap(markRows, daysOff);
      const now = new Date();
      const s = summarize(passes as PassInput[], marks, todayIso(now));
      const session = s.sessions.find((x) => x.date === date);
      if (!session || session.st !== 'plan') {
        throw new BadRequestException('В этот день нет тренировки по абонементу');
      }
      const pass = passes.find((p) => p.id === session.passId);
      const used = s.sessions.filter(
        (x) => x.passId === session.passId && x.st === 'frozen',
      ).length;
      if (used >= (pass?.freezes ?? 0)) {
        throw new BadRequestException('Заморозки на этот абонемент закончились');
      }
      if (!freezeAllowedAt(date, pass?.time, now)) {
        throw new BadRequestException(
          pass?.time
            ? 'Заморозить можно не позже чем за 2 часа до тренировки. Напишите Елене'
            : 'Заморозить можно не позже чем накануне. Напишите Елене',
        );
      }
      await tx.clientSessionMark.upsert({
        where: { clientId_date: { clientId: profile.id, date } },
        create: { clientId: profile.id, date, kind: 'FROZEN', byTrainer: false },
        update: { kind: 'FROZEN', byTrainer: false },
      });
    });
    return this.getMyPass(userId);
  }

  /** Клиентка возвращает тренировку, которую сама заморозила (пока день не наступил) */
  async unfreezeMyDay(userId: string, date: string) {
    if (!isIsoDate(date)) throw new BadRequestException('Неверная дата');
    const profile = await this.myProfile(userId);
    const mark = await this.prisma.clientSessionMark.findUnique({
      where: { clientId_date: { clientId: profile.id, date } },
    });
    if (!mark || mark.kind !== 'FROZEN' || mark.byTrainer) {
      throw new BadRequestException('Этот день нельзя вернуть. Напишите Елене');
    }
    if (date < todayIso()) {
      throw new BadRequestException('Этот день уже прошёл');
    }
    await this.prisma.clientSessionMark.delete({ where: { id: mark.id } });
    return this.getMyPass(userId);
  }

  // ===== Тренер =====

  private async clientOr404(clientId: string) {
    const p = await this.prisma.clientProfile.findUnique({
      where: { id: clientId },
    });
    if (!p) throw new NotFoundException('Клиент не найден');
    return p;
  }

  /** Все активные клиентки с расписанием — один запрос для экрана тренера */
  async overview() {
    const clients = await this.prisma.clientProfile.findMany({
      where: { status: 'ACTIVE' },
      include: {
        user: {
          select: {
            id: true,
            telegramId: true,
            firstName: true,
            lastName: true,
            username: true,
            photoUrl: true,
          },
        },
        passes: true,
        sessionMarks: true,
      },
    });
    const daysOff = await this.prisma.gymDayOff.findMany({ orderBy: { date: 'asc' } });
    const now = new Date();
    return {
      today: todayIso(now),
      daysOff: daysOff.map((d) => ({ date: d.date, note: d.note })),
      clients: clients.map((c) => ({
        id: c.id,
        displayName: c.displayName,
        fullName: (c.questionnaire as any)?.fullName || null,
        user: c.user,
        ...this.view(c.passes, this.marksMap(c.sessionMarks, daysOff), now),
      })),
    };
  }

  async getClientPass(clientId: string) {
    await this.clientOr404(clientId);
    const { passes, marks } = await this.load(clientId);
    return this.view(passes, marks);
  }

  async addPass(clientId: string, dto: CreatePassInput) {
    await this.clientOr404(clientId);
    if (!isIsoDate(dto.paidAt) || !isIsoDate(dto.startDate)) {
      throw new BadRequestException('Неверная дата');
    }
    const days = [...new Set(dto.days)].sort();
    if (!days.length) throw new BadRequestException('Выберите дни тренировок');
    await this.prisma.clientPass.create({
      data: {
        clientId,
        total: dto.total,
        amount: dto.amount,
        paidAt: dto.paidAt,
        startDate: dto.startDate,
        days,
        time: dto.time || null,
        freezes: dto.freezes ?? 2,
      },
    });
    return this.getClientPass(clientId);
  }

  /** Удалить ошибочно внесённую оплату */
  async deletePass(passId: string) {
    const pass = await this.prisma.clientPass.findUnique({
      where: { id: passId },
    });
    if (!pass) throw new NotFoundException('Оплата не найдена');
    await this.prisma.clientPass.delete({ where: { id: passId } });
    return this.getClientPass(pass.clientId);
  }

  /** Отметка тренера на день: заморозка (со списанием / без), пропуск или снять отметку */
  async setMark(clientId: string, date: string, kind: string | null) {
    await this.clientOr404(clientId);
    if (!isIsoDate(date)) throw new BadRequestException('Неверная дата');
    if (await this.prisma.gymDayOff.findUnique({ where: { date } })) {
      throw new BadRequestException('В этот день выходной зала. Сначала уберите выходной');
    }
    if (kind === null || kind === '') {
      await this.prisma.clientSessionMark.deleteMany({
        where: { clientId, date },
      });
      return this.getClientPass(clientId);
    }
    if (!TRAINER_MARKS.includes(kind as MarkKind)) {
      throw new BadRequestException('Неизвестная отметка');
    }
    const { passes, marks } = await this.load(clientId);
    // день должен быть днём тренировки (с текущими отметками или без них)
    const without = { ...marks };
    delete without[date];
    const s = summarize(passes as PassInput[], without, todayIso());
    if (!s.sessions.some((x) => x.date === date)) {
      throw new BadRequestException('В этот день нет тренировки по абонементу');
    }
    await this.prisma.clientSessionMark.upsert({
      where: { clientId_date: { clientId, date } },
      create: { clientId, date, kind, byTrainer: true },
      update: { kind, byTrainer: true },
    });
    return this.getClientPass(clientId);
  }

  // ===== Выходные зала =====

  async listDaysOff() {
    const rows = await this.prisma.gymDayOff.findMany({ orderBy: { date: 'asc' } });
    return rows.map((d) => ({ date: d.date, note: d.note }));
  }

  /** Отметить день выходным для всех: тренировки этого дня переносятся в конец абонементов */
  async addDayOff(date: string, note?: string | null) {
    if (!isIsoDate(date)) throw new BadRequestException('Неверная дата');
    const text = (note || '').trim().slice(0, 80) || null;
    await this.prisma.gymDayOff.upsert({
      where: { date },
      create: { date, note: text },
      update: { note: text },
    });
    return this.listDaysOff();
  }

  async removeDayOff(date: string) {
    if (!isIsoDate(date)) throw new BadRequestException('Неверная дата');
    await this.prisma.gymDayOff.deleteMany({ where: { date } });
    return this.listDaysOff();
  }
}
