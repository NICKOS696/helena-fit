import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMeasurementDto } from './dto/measurement.dto';
import { join, resolve } from 'path';
import { heicToJpeg, isHeic } from '../upload/heic';
import { access, mkdir, rename, unlink } from 'fs/promises';

// Приватное хранилище фото (nginx его не раздаёт, доступ только через API)
export const PRIVATE_UPLOAD_DIR =
  process.env.PRIVATE_UPLOAD_DIR || './private-uploads';

const MEASUREMENT_FIELDS = [
  'weight',
  'chest',
  'waist',
  'belly',
  'hips',
  'thigh',
  'arm',
] as const;

@Injectable()
export class ClientsService {
  constructor(private prisma: PrismaService) {}

  // ===== Для клиента (Mini App) =====

  /** Профиль клиента текущего пользователя; null — не клиент (гейт для UI). */
  async getMyProfile(userId: string) {
    const profile = await this.prisma.clientProfile.findUnique({
      where: { userId },
    });
    if (!profile || profile.status !== 'ACTIVE') return { isClient: false };
    return {
      isClient: true,
      startedAt: profile.startedAt,
      hasQuestionnaire: !!profile.questionnaire,
      questionnaire: profile.questionnaire,
    };
  }

  /** Первичная анкета: ФИО, дата рождения, состояние здоровья (один раз). */
  async submitQuestionnaire(
    userId: string,
    dto: { fullName: string; birthDate: string; health: string },
  ) {
    const profile = await this.requireActiveProfile(userId);
    return this.prisma.clientProfile.update({
      where: { id: profile.id },
      data: {
        questionnaire: {
          fullName: dto.fullName.trim(),
          birthDate: dto.birthDate,
          health: dto.health.trim(),
          filledAt: new Date().toISOString(),
        },
      },
      select: { id: true },
    });
  }

  // ===== Впечатления от тренировок =====

  async getMyFeedback(userId: string) {
    const profile = await this.requireActiveProfile(userId);
    return this.prisma.clientFeedback.findMany({
      where: { clientId: profile.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async addMyFeedback(userId: string, text: string) {
    const profile = await this.requireActiveProfile(userId);
    return this.prisma.clientFeedback.create({
      data: { clientId: profile.id, text: text.trim() },
    });
  }

  async deleteMyFeedback(userId: string, feedbackId: string) {
    const profile = await this.requireActiveProfile(userId);
    const f = await this.prisma.clientFeedback.findFirst({
      where: { id: feedbackId, clientId: profile.id },
    });
    if (!f) throw new NotFoundException('Комментарий не найден');
    await this.prisma.clientFeedback.delete({ where: { id: f.id } });
    return { success: true };
  }

  /** Активный профиль клиента или 404 — общая проверка для клиентских операций. */
  private async requireActiveProfile(userId: string) {
    const profile = await this.prisma.clientProfile.findUnique({
      where: { userId },
    });
    if (!profile || profile.status !== 'ACTIVE') {
      throw new NotFoundException('Клиентский доступ не открыт');
    }
    return profile;
  }

  async getMyMeasurements(userId: string) {
    const profile = await this.requireActiveProfile(userId);
    return this.prisma.clientMeasurement.findMany({
      where: { clientId: profile.id },
      orderBy: { date: 'desc' },
      take: 200,
    });
  }

  async addMyMeasurement(userId: string, dto: CreateMeasurementDto) {
    const profile = await this.requireActiveProfile(userId);
    return this.createMeasurement(profile.id, dto, false);
  }

  /** Удалить свой замер (например, ошибочный) */
  async deleteMyMeasurement(userId: string, measurementId: string) {
    const profile = await this.requireActiveProfile(userId);
    const m = await this.prisma.clientMeasurement.findFirst({
      where: { id: measurementId, clientId: profile.id },
    });
    if (!m) throw new NotFoundException('Замер не найден');
    await this.prisma.clientMeasurement.delete({ where: { id: m.id } });
    return { success: true };
  }

  // ===== Для тренера (админка) =====

  async listClients() {
    const clients = await this.prisma.clientProfile.findMany({
      orderBy: { createdAt: 'desc' },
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
        measurements: {
          orderBy: { date: 'desc' },
          take: 1,
        },
        // последние фото: по ним видно дату последнего фотоотчёта и сколько в нём ракурсов
        photos: {
          orderBy: { date: 'desc' },
          take: 8,
          select: { date: true, angle: true },
        },
      },
    });
    // день по Ташкенту (UTC+5)
    const dayOf = (d: Date) => new Date(d.getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10);
    return clients.map((c) => ({
      id: c.id,
      status: c.status,
      startedAt: c.startedAt,
      notes: c.notes,
      displayName: c.displayName,
      fullName: (c.questionnaire as any)?.fullName || null,
      user: c.user,
      lastMeasurement: c.measurements[0] || null,
      lastPhoto: c.photos[0]
        ? {
            date: c.photos[0].date,
            // сколько разных ракурсов снято в день последнего фотоотчёта (из 4)
            count: new Set(
              c.photos
                .filter((p) => dayOf(p.date) === dayOf(c.photos[0].date))
                .map((p) => p.angle),
            ).size,
          }
        : null,
    }));
  }

  /** Отметить пользователя как клиента (или реактивировать архивного). */
  async markClient(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Пользователь не найден');

    const existing = await this.prisma.clientProfile.findUnique({
      where: { userId },
    });
    if (existing) {
      if (existing.status === 'ACTIVE') {
        throw new ConflictException('Пользователь уже клиент');
      }
      return this.prisma.clientProfile.update({
        where: { id: existing.id },
        data: { status: 'ACTIVE' },
      });
    }
    return this.prisma.clientProfile.create({ data: { userId } });
  }

  /** Снять отметку клиента: архивируем (история замеров сохраняется). */
  async archiveClient(profileId: string) {
    await this.getClientOr404(profileId);
    return this.prisma.clientProfile.update({
      where: { id: profileId },
      data: { status: 'ARCHIVED' },
    });
  }

  async updateNotes(profileId: string, notes: string) {
    await this.getClientOr404(profileId);
    return this.prisma.clientProfile.update({
      where: { id: profileId },
      data: { notes },
    });
  }

  /** Имя, которое тренер вписал сам (в Telegram бывает ник или смайлик); пустое — убрать */
  async updateName(profileId: string, name: string) {
    await this.getClientOr404(profileId);
    const displayName = name.trim().slice(0, 80) || null;
    return this.prisma.clientProfile.update({
      where: { id: profileId },
      data: { displayName },
      select: { id: true, displayName: true },
    });
  }

  /** Карточка клиента: профиль + все замеры. */
  async getClientCard(profileId: string) {
    const profile = await this.prisma.clientProfile.findUnique({
      where: { id: profileId },
      include: {
        user: {
          select: {
            id: true,
            telegramId: true,
            firstName: true,
            lastName: true,
            username: true,
            photoUrl: true,
            createdAt: true,
          },
        },
        measurements: { orderBy: { date: 'desc' }, take: 500 },
        feedback: { orderBy: { createdAt: 'desc' }, take: 100 },
        trainerNotes: { orderBy: { createdAt: 'desc' }, take: 300 },
      },
    });
    if (!profile) throw new NotFoundException('Клиент не найден');
    return profile;
  }

  /** Новая заметка тренера — с датой, когда её записали */
  async addNote(profileId: string, text: string) {
    await this.getClientOr404(profileId);
    const clean = text.trim().slice(0, 2000);
    if (!clean) throw new BadRequestException('Пустая заметка');
    return this.prisma.clientNote.create({ data: { clientId: profileId, text: clean } });
  }

  async deleteNote(profileId: string, noteId: string) {
    const note = await this.prisma.clientNote.findFirst({
      where: { id: noteId, clientId: profileId },
    });
    if (!note) throw new NotFoundException('Заметка не найдена');
    await this.prisma.clientNote.delete({ where: { id: note.id } });
    return { ok: true };
  }

  async addMeasurementByTrainer(profileId: string, dto: CreateMeasurementDto) {
    await this.getClientOr404(profileId);
    return this.createMeasurement(profileId, dto, true);
  }

  async deleteMeasurementByTrainer(profileId: string, measurementId: string) {
    const m = await this.prisma.clientMeasurement.findFirst({
      where: { id: measurementId, clientId: profileId },
    });
    if (!m) throw new NotFoundException('Замер не найден');
    await this.prisma.clientMeasurement.delete({ where: { id: m.id } });
    return { success: true };
  }

  // ===== Фото прогресса =====

  /** Мои фото (клиент) */
  async getMyPhotos(userId: string) {
    const profile = await this.requireActiveProfile(userId);
    return this.listPhotos(profile.id);
  }

  async addMyPhoto(
    userId: string,
    file: Express.Multer.File,
    angle: string,
    date?: string,
  ) {
    const profile = await this.requireActiveProfile(userId);
    // Клиент может ДОПОЛНИТЬ прошлый фотоотчёт недостающим ракурсом, но не
    // заменить уже загруженное фото (заменять можно только сегодняшние).
    if (date && file && ['FRONT', 'SIDE_LEFT', 'SIDE_RIGHT', 'BACK'].includes(angle)) {
      const TZ_MS = 5 * 3600 * 1000; // границы дня — по Ташкенту
      const dayOf = (d: Date) => Math.floor((d.getTime() + TZ_MS) / 86400000);
      const target = new Date(date);
      const reject = async (message: string) => {
        // Файл уже сохранён multer-ом — убираем, раз не принимаем
        try {
          await unlink(join(PRIVATE_UPLOAD_DIR, file.filename));
        } catch {
          /* файла может уже не быть */
        }
        throw new ConflictException(message);
      };
      if (isNaN(target.getTime())) await reject('Неверная дата фотоотчёта');
      const today = dayOf(new Date());
      if (dayOf(target) > today) await reject('Нельзя загрузить фото на будущую дату');
      if (dayOf(target) < today) {
        const dayStart = new Date(dayOf(target) * 86400000 - TZ_MS);
        const dayEnd = new Date(dayStart.getTime() + 24 * 3600 * 1000);
        const exists = await this.prisma.clientPhoto.findFirst({
          where: {
            clientId: profile.id,
            angle: angle as any,
            date: { gte: dayStart, lt: dayEnd },
          },
          select: { id: true },
        });
        if (exists) {
          await reject('Это фото уже загружено — в прошлом фотоотчёте его нельзя заменить');
        }
      }
    }
    return this.createPhoto(profile.id, file, angle, date, false);
  }

  async deleteMyPhoto(userId: string, photoId: string) {
    const profile = await this.requireActiveProfile(userId);
    return this.removePhoto(profile.id, photoId);
  }

  /** Абсолютный путь к файлу фото — только если фото принадлежит этому клиенту */
  async getMyPhotoPath(userId: string, photoId: string, thumb = false) {
    const profile = await this.requireActiveProfile(userId);
    const path = await this.photoPath(profile.id, photoId);
    return thumb ? this.thumbFor(path) : path;
  }

  /** Фото клиента (тренер) */
  async getClientPhotos(profileId: string) {
    await this.getClientOr404(profileId);
    return this.listPhotos(profileId);
  }

  async addPhotoByTrainer(
    profileId: string,
    file: Express.Multer.File,
    angle: string,
    date?: string,
  ) {
    await this.getClientOr404(profileId);
    return this.createPhoto(profileId, file, angle, date, true);
  }

  async deletePhotoByTrainer(profileId: string, photoId: string) {
    return this.removePhoto(profileId, photoId);
  }

  async getPhotoPathByTrainer(profileId: string, photoId: string, thumb = false) {
    const path = await this.photoPath(profileId, photoId);
    return thumb ? this.thumbFor(path) : path;
  }

  /** Путь к миниатюре рядом с оригиналом (в той же закрытой папке). */
  private thumbPathOf(original: string) {
    const name = original.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
    return resolve(PRIVATE_UPLOAD_DIR, 'thumbs', `${name}.jpg`);
  }

  /**
   * Миниатюра для плиток (720px по ширине): делается один раз при первом показе
   * и лежит в закрытой папке рядом с оригиналами. Оригинал не меняется. Если
   * сделать не вышло — отдаём оригинал, фото всё равно покажется.
   */
  private async thumbFor(original: string): Promise<string> {
    const out = this.thumbPathOf(original);
    try {
      await access(out);
      return out;
    } catch {
      /* миниатюры ещё нет */
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const sharp = require('sharp');
      await mkdir(resolve(PRIVATE_UPLOAD_DIR, 'thumbs'), { recursive: true });
      const tmp = `${out}.${process.pid}.${Date.now()}.tmp`;
      await sharp(original)
        .rotate() // учесть поворот из данных камеры
        .resize({ width: 720, withoutEnlargement: true })
        .jpeg({ quality: 78 })
        .toFile(tmp);
      await rename(tmp, out);
      return out;
    } catch {
      return original;
    }
  }

  private async dropFile(filePath: string) {
    for (const p of [join(PRIVATE_UPLOAD_DIR, filePath), this.thumbPathOf(filePath)]) {
      try {
        await unlink(p);
      } catch {
        /* файла может уже не быть */
      }
    }
  }

  private listPhotos(clientId: string) {
    return this.prisma.clientPhoto.findMany({
      where: { clientId },
      orderBy: { date: 'desc' },
      take: 500,
      select: { id: true, date: true, angle: true, byTrainer: true },
    });
  }

  private async createPhoto(
    clientId: string,
    file: Express.Multer.File,
    angle: string,
    date: string | undefined,
    byTrainer: boolean,
  ) {
    if (!file) throw new ConflictException('Файл не получен');
    if (!['FRONT', 'SIDE_LEFT', 'SIDE_RIGHT', 'BACK'].includes(angle)) {
      await this.dropFile(file.filename);
      throw new ConflictException('Неверный ракурс');
    }
    // Фото с iPhone (HEIC) браузеры не показывают — сразу делаем JPEG
    if (isHeic(file)) await heicToJpeg(file);
    // Новое фото ракурса заменяет прежнее за тот же день (и его файл).
    // Границы дня — по Ташкенту (UTC+5), как их видит пользователь.
    const TZ_MS = 5 * 3600 * 1000;
    const target = date ? new Date(date) : new Date();
    const dayStart = new Date(
      Math.floor((target.getTime() + TZ_MS) / 86400000) * 86400000 - TZ_MS,
    );
    const dayEnd = new Date(dayStart.getTime() + 24 * 3600 * 1000);
    const olds = await this.prisma.clientPhoto.findMany({
      where: {
        clientId,
        angle: angle as any,
        date: { gte: dayStart, lt: dayEnd },
      },
    });
    for (const o of olds) {
      await this.prisma.clientPhoto.delete({ where: { id: o.id } });
      await this.dropFile(o.filePath);
    }
    return this.prisma.clientPhoto.create({
      data: {
        clientId,
        angle: angle as any,
        filePath: file.filename,
        date: date ? new Date(date) : new Date(),
        byTrainer,
      },
      select: { id: true, date: true, angle: true, byTrainer: true },
    });
  }

  private async removePhoto(clientId: string, photoId: string) {
    const photo = await this.prisma.clientPhoto.findFirst({
      where: { id: photoId, clientId },
    });
    if (!photo) throw new NotFoundException('Фото не найдено');
    await this.prisma.clientPhoto.delete({ where: { id: photo.id } });
    // Файл убираем тоже; если его уже нет — не падаем
    await this.dropFile(photo.filePath);
    return { success: true };
  }

  private async photoPath(clientId: string, photoId: string) {
    const photo = await this.prisma.clientPhoto.findFirst({
      where: { id: photoId, clientId },
    });
    if (!photo) throw new NotFoundException('Фото не найдено');
    // resolve корректно работает и с абсолютным PRIVATE_UPLOAD_DIR (в контейнере),
    // и с относительным (в dev): join ломал абсолютный путь, склеивая его с cwd.
    return resolve(PRIVATE_UPLOAD_DIR, photo.filePath);
  }

  // ===== Общее =====

  private async getClientOr404(profileId: string) {
    const p = await this.prisma.clientProfile.findUnique({
      where: { id: profileId },
    });
    if (!p) throw new NotFoundException('Клиент не найден');
    return p;
  }

  private createMeasurement(
    clientId: string,
    dto: CreateMeasurementDto,
    byTrainer: boolean,
  ) {
    // Пустой замер не сохраняем
    const hasValue = MEASUREMENT_FIELDS.some(
      (f) => dto[f] !== undefined && dto[f] !== null,
    );
    if (!hasValue) {
      throw new ConflictException('Заполните хотя бы одно измерение');
    }
    return this.prisma.clientMeasurement.create({
      data: {
        clientId,
        date: dto.date ? new Date(dto.date) : new Date(),
        weight: dto.weight ?? null,
        chest: dto.chest ?? null,
        waist: dto.waist ?? null,
        belly: dto.belly ?? null,
        hips: dto.hips ?? null,
        thigh: dto.thigh ?? null,
        arm: dto.arm ?? null,
        note: dto.note || null,
        byTrainer,
      },
    });
  }
}
