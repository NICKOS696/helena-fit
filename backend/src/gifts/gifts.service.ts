import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { giftLink, giftShareLink, newGiftCode, siteOrigin } from './gift-code';

const API_BASE = process.env.TELEGRAM_API_BASE || 'https://api.telegram.org';

type GiftRow = {
  id: string;
  code: string;
  buyerId: string | null;
  itemType: 'WORKOUT_COLLECTION' | 'RECIPE_COLLECTION';
  itemId: string;
  transactionId: string | null;
  source: string;
  note: string | null;
  redeemedById: string | null;
  redeemedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
};

const statusOf = (g: GiftRow) =>
  g.revokedAt ? 'revoked' : g.redeemedById ? 'redeemed' : 'available';

const nameOf = (u?: { firstName: string | null; username: string | null } | null) =>
  u ? u.firstName?.trim() || (u.username ? `@${u.username}` : '') : '';

@Injectable()
export class GiftsService {
  private readonly logger = new Logger(GiftsService.name);

  constructor(private prisma: PrismaService) {}

  private async collectionOf(g: Pick<GiftRow, 'itemType' | 'itemId'>) {
    const select = { id: true, title: true, coverImage: true } as const;
    const c =
      g.itemType === 'WORKOUT_COLLECTION'
        ? await this.prisma.workoutCollection.findUnique({ where: { id: g.itemId }, select })
        : await this.prisma.recipeCollection.findUnique({ where: { id: g.itemId }, select });
    return {
      type: g.itemType === 'WORKOUT_COLLECTION' ? 'WORKOUT' : 'RECIPE',
      collectionId: g.itemId,
      title: c?.title || 'Сборник',
      coverImage: c?.coverImage || null,
    };
  }

  private async hasAccess(userId: string, g: Pick<GiftRow, 'itemType' | 'itemId'>) {
    const where = { userId_collectionId: { userId, collectionId: g.itemId } };
    const a =
      g.itemType === 'WORKOUT_COLLECTION'
        ? await this.prisma.workoutCollectionAccess.findUnique({ where })
        : await this.prisma.recipeCollectionAccess.findUnique({ where });
    return !!a;
  }

  private async usersById(ids: (string | null)[]) {
    const list = [...new Set(ids.filter((x): x is string => !!x))];
    if (!list.length) return new Map<string, any>();
    const users = await this.prisma.user.findMany({
      where: { id: { in: list } },
      select: { id: true, firstName: true, username: true, telegramId: true },
    });
    return new Map(users.map((u) => [u.id, u]));
  }

  /** Подарки, которые купил пользователь (экран «Мои подарки»). */
  async listMine(userId: string) {
    const gifts = (await this.prisma.gift.findMany({
      where: { buyerId: userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })) as GiftRow[];
    const users = await this.usersById(gifts.map((g) => g.redeemedById));
    return Promise.all(
      gifts.map(async (g) => ({
        id: g.id,
        code: g.code,
        link: giftLink(g.code),
        shareLink: giftShareLink(g.code),
        status: statusOf(g),
        createdAt: g.createdAt,
        redeemedAt: g.redeemedAt,
        redeemedByName: nameOf(users.get(g.redeemedById || '')),
        ...(await this.collectionOf(g)),
      })),
    );
  }

  /** Полный адрес обложки в JPEG (PNG-обложки имеют лёгкую копию в /uploads/opt/). */
  private coverUrl(cover?: string | null): string {
    let img = cover || '';
    const m = img.match(/^(.*\/uploads\/)([^/]+)\.png$/i);
    if (m) img = `${m[1]}opt/${m[2]}.jpg`;
    if (img.startsWith('/')) img = siteOrigin() + img;
    return img;
  }

  /**
   * Открытка для отправки из бота: фото сборника, поздравление и кнопка
   * «Открыть подарок». Telegram готовит сообщение, а покупатель сам выбирает,
   * кому его отправить. Возвращает id заготовки или null, если не вышло
   * (тогда приложение отправит обычный текст со ссылкой).
   */
  async prepareShare(giftId: string, userId: string): Promise<{ preparedId: string | null }> {
    const g = (await this.prisma.gift.findUnique({ where: { id: giftId } })) as GiftRow | null;
    if (!g || g.buyerId !== userId) throw new NotFoundException('Подарок не найден');
    if (statusOf(g) !== 'available') throw new ConflictException('Подарок уже открыт или отменён');
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const buyer = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { telegramId: true },
    });
    if (!token || !buyer?.telegramId) return { preparedId: null };

    const c = await this.collectionOf(g);
    const text = `🎁 У меня для тебя подарок — «${c.title}» от Helena Fit.\n\nНажми на кнопку, и он откроется у тебя в боте 💚`;
    const reply_markup = {
      inline_keyboard: [[{ text: '🎁 Открыть подарок', url: giftLink(g.code) }]],
    };
    const img = this.coverUrl(c.coverImage);
    const result = img
      ? {
          type: 'photo',
          id: g.id.slice(0, 32),
          photo_url: img,
          thumbnail_url: img,
          caption: text,
          reply_markup,
        }
      : {
          type: 'article',
          id: g.id.slice(0, 32),
          title: 'Подарок',
          input_message_content: { message_text: text },
          reply_markup,
        };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${API_BASE}/bot${token}/savePreparedInlineMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: Number(buyer.telegramId),
          result,
          allow_user_chats: true,
          allow_group_chats: true,
        }),
        signal: controller.signal,
      });
      const json: any = await res.json();
      if (!json.ok) {
        this.logger.warn(`Gift card prepare failed: ${json.description || res.status}`);
        return { preparedId: null };
      }
      return { preparedId: json.result?.id || null };
    } catch (e) {
      this.logger.warn(`Gift card prepare error: ${(e as Error).message}`);
      return { preparedId: null };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Страница-открытка для ссылки в сообщении: Telegram берёт из неё картинку и
   * подпись для карточки, а человека она сразу перекидывает в бот.
   */
  async cardHtml(code: string): Promise<string | null> {
    if (!/^[A-Za-z0-9]{6,40}$/.test(code)) return null;
    const g = (await this.prisma.gift.findUnique({ where: { code } })) as GiftRow | null;
    if (!g) return null;
    const c = await this.collectionOf(g);
    const esc = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const img = this.coverUrl(c.coverImage);
    const to = giftLink(g.code);
    const title = '🎁 Вам подарок от Helena Fit';
    const desc = `«${c.title}» — нажмите, чтобы открыть подарок в боте`;
    return `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta property="og:type" content="website">
<meta property="og:site_name" content="Helena Fit">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${img ? `<meta property="og:image" content="${esc(img)}">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0;url=${esc(to)}">
</head><body style="font-family:system-ui,sans-serif;background:#F3F1EB;color:#2F302B;text-align:center;padding:48px 20px">
<p style="font-size:20px;font-weight:600">${esc(title)}</p>
<p>${esc(desc)}</p>
<p><a href="${esc(to)}" style="display:inline-block;background:#6F7B58;color:#fff;padding:12px 22px;border-radius:14px;text-decoration:none">Открыть подарок</a></p>
</body></html>`;
  }

  /** Что увидит человек, открывший подарочную ссылку. */
  async preview(code: string, userId?: string) {
    const g = (await this.prisma.gift.findUnique({ where: { code } })) as GiftRow | null;
    if (!g) throw new NotFoundException('Подарок не найден');
    const buyer = g.buyerId
      ? await this.prisma.user.findUnique({
          where: { id: g.buyerId },
          select: { firstName: true, username: true },
        })
      : null;
    return {
      status: statusOf(g),
      fromName: nameOf(buyer),
      mine: !!userId && g.redeemedById === userId,
      own: !!userId && g.buyerId === userId,
      alreadyHave: userId ? await this.hasAccess(userId, g) : false,
      ...(await this.collectionOf(g)),
    };
  }

  /** Открыть подарок: доступ получает тот, кто активировал ссылку. */
  async redeem(code: string, userId: string) {
    const g = (await this.prisma.gift.findUnique({ where: { code } })) as GiftRow | null;
    if (!g) throw new NotFoundException('Подарок не найден');
    const target = await this.collectionOf(g);
    if (g.revokedAt) throw new ConflictException('Этот подарок отменён');
    if (g.redeemedById === userId) return { ok: true, ...target };
    if (g.redeemedById) {
      throw new ConflictException('Этот подарок уже открыл другой человек');
    }
    if (await this.hasAccess(userId, g)) {
      throw new ConflictException(
        'У вас уже есть этот сборник. Подарок не использован — его можно передать другому.',
      );
    }

    // Подарок за оплату действует, только пока оплата не возвращена
    if (g.transactionId) {
      const paid = await this.prisma.transaction.findUnique({
        where: { id: g.transactionId },
        select: { status: true },
      });
      if (paid?.status !== 'COMPLETED') {
        throw new ConflictException('Этот подарок отменён');
      }
    }

    // Занять подарок и выдать доступ — одной операцией: из двух одновременных
    // нажатий пройдёт одно, а отмена/возврат не проскочит между шагами.
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.gift.updateMany({
        where: { id: g.id, redeemedById: null, revokedAt: null },
        data: { redeemedById: userId, redeemedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new ConflictException('Этот подарок уже открыли или отменили');
      }
      const where = { userId_collectionId: { userId, collectionId: g.itemId } };
      const data = { userId, collectionId: g.itemId };
      if (g.itemType === 'WORKOUT_COLLECTION') {
        await tx.workoutCollectionAccess.upsert({ where, update: {}, create: data });
      } else {
        await tx.recipeCollectionAccess.upsert({ where, update: {}, create: data });
      }
    });

    void this.tellBuyer(g, userId, target.title);
    return { ok: true, ...target };
  }

  /** Сообщение покупателю «подарок открыли» — не мешает активации, если не ушло. */
  private async tellBuyer(g: GiftRow, redeemerId: string, title: string) {
    try {
      if (!g.buyerId || g.buyerId === redeemerId) return;
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (!token) return;
      const users = await this.usersById([g.buyerId, redeemerId]);
      const buyer = users.get(g.buyerId);
      if (!buyer?.telegramId) return;
      const who = nameOf(users.get(redeemerId));
      const text = `🎁 Ваш подарок «${title}» открыли${who ? ` — ${who}` : ''}. Спасибо, что дарите Helena Fit 💚`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        await fetch(`${API_BASE}/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: buyer.telegramId, text }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      this.logger.warn(`Gift notice failed: ${(e as Error).message}`);
    }
  }

  // ===== Админка =====

  async adminList() {
    const gifts = (await this.prisma.gift.findMany({
      orderBy: { createdAt: 'desc' },
      take: 300,
    })) as GiftRow[];
    const users = await this.usersById(gifts.flatMap((g) => [g.buyerId, g.redeemedById]));
    return Promise.all(
      gifts.map(async (g) => ({
        id: g.id,
        link: giftLink(g.code),
        status: statusOf(g),
        source: g.source,
        note: g.note,
        createdAt: g.createdAt,
        redeemedAt: g.redeemedAt,
        buyerName: nameOf(users.get(g.buyerId || '')),
        redeemedByName: nameOf(users.get(g.redeemedById || '')),
        ...(await this.collectionOf(g)),
      })),
    );
  }

  /** Выдать подарочную ссылку вручную (оплата картой МИР и т.п.). */
  async adminCreate(dto: { collectionType: string; collectionId: string; note?: string }) {
    const itemType =
      dto.collectionType === 'WORKOUT' ? 'WORKOUT_COLLECTION' : 'RECIPE_COLLECTION';
    const exists =
      itemType === 'WORKOUT_COLLECTION'
        ? await this.prisma.workoutCollection.findUnique({ where: { id: dto.collectionId } })
        : await this.prisma.recipeCollection.findUnique({ where: { id: dto.collectionId } });
    if (!exists) throw new BadRequestException('Сборник не найден');
    const g = await this.prisma.gift.create({
      data: {
        code: newGiftCode(),
        itemType,
        itemId: dto.collectionId,
        source: 'ADMIN',
        note: (dto.note || '').trim().slice(0, 200) || null,
      },
    });
    return { id: g.id, link: giftLink(g.code), title: exists.title };
  }

  /** Отменить ещё не открытый подарок (ссылка перестаёт работать). */
  async adminRevoke(id: string) {
    const g = (await this.prisma.gift.findUnique({ where: { id } })) as GiftRow | null;
    if (!g) throw new NotFoundException('Подарок не найден');
    // Отмена — одной условной записью: если подарок успели открыть, она не пройдёт
    const done = await this.prisma.gift.updateMany({
      where: { id, redeemedById: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (done.count === 0) {
      const now = (await this.prisma.gift.findUnique({ where: { id } })) as GiftRow | null;
      if (now?.redeemedById) {
        throw new ConflictException('Подарок уже открыт — отменить его нельзя');
      }
    }
    return { ok: true };
  }
}
