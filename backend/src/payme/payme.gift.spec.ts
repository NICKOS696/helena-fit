import { PaymeService } from './payme.service';

/**
 * Покупка в подарок: после оплаты доступ покупателю не открывается, создаётся
 * подарок; обычная покупка работает как раньше; возврат гасит подарок.
 */
describe('PaymeService: подарок', () => {
  function setup(tx: any, gift: any = null) {
    const calls: string[] = [];
    const state = { tx: { ...tx }, gift };
    const prisma: any = {
      transaction: {
        findFirst: async () => state.tx,
        update: (args: any) => {
          calls.push('tx.update:' + args.data.status);
          Object.assign(state.tx, args.data);
          return Promise.resolve(state.tx);
        },
      },
      gift: {
        upsert: (args: any) => {
          calls.push('gift.upsert');
          state.gift = state.gift || { id: 'g1', ...args.create };
          return Promise.resolve(state.gift);
        },
        findUnique: async () => state.gift,
        update: async (args: any) => {
          calls.push('gift.update');
          Object.assign(state.gift, args.data);
          return state.gift;
        },
      },
      recipeCollectionAccess: {
        findUnique: async () => null,
        create: async (args: any) => {
          calls.push('access.create:' + args.data.userId);
        },
        deleteMany: async (args: any) => {
          calls.push('access.delete:' + args.where.userId);
        },
      },
      $transaction: async (ops: any) =>
        typeof ops === 'function' ? ops(prisma) : Promise.all(ops),
    };
    const config: any = { get: () => 'key' };
    const service = new PaymeService(prisma, config);
    const auth = 'Basic ' + Buffer.from('Paycom:key').toString('base64');
    const call = (method: string, params: any) =>
      service.handleWebhook({ method, params }, auth);
    return { call, calls, state };
  }

  const base = {
    id: 'tx-1',
    userId: 'buyer',
    itemType: 'RECIPE_COLLECTION',
    itemId: 'col-1',
    amount: 1000,
    status: 'PENDING',
    paymeTransactionId: 'p1',
    createdAt: new Date(),
  };

  it('подарок: создаёт Gift и не открывает доступ покупателю', async () => {
    const { call, calls, state } = setup({ ...base, isGift: true });
    const res = await call('PerformTransaction', { id: 'p1' });
    expect(res.result.state).toBe(2);
    expect(calls).toContain('gift.upsert');
    expect(calls.some((c) => c.startsWith('access.create'))).toBe(false);
    expect(state.gift).toMatchObject({
      buyerId: 'buyer',
      itemId: 'col-1',
      transactionId: 'tx-1',
      source: 'PAYME',
    });
    expect(state.gift.code).toMatch(/^[A-Za-z0-9]{14}$/);
  });

  it('обычная покупка: доступ покупателю, подарок не создаётся', async () => {
    const { call, calls } = setup({ ...base, isGift: false });
    const res = await call('PerformTransaction', { id: 'p1' });
    expect(res.result.state).toBe(2);
    expect(calls).toContain('access.create:buyer');
    expect(calls).not.toContain('gift.upsert');
  });

  it('возврат подарка: ссылка гасится, доступ получателя снимается', async () => {
    const { call, calls, state } = setup(
      { ...base, isGift: true, status: 'COMPLETED' },
      { id: 'g1', transactionId: 'tx-1', itemType: 'RECIPE_COLLECTION', itemId: 'col-1', redeemedById: 'friend', revokedAt: null },
    );
    const res = await call('CancelTransaction', { id: 'p1', reason: 5 });
    expect(res.result.state).toBe(-2);
    expect(state.gift.revokedAt).toBeInstanceOf(Date);
    expect(calls).toContain('access.delete:friend');
    expect(calls).not.toContain('access.delete:buyer');
  });

  it('возврат обычной покупки: снимается доступ покупателя', async () => {
    const { call, calls } = setup({ ...base, isGift: false, status: 'COMPLETED' });
    await call('CancelTransaction', { id: 'p1', reason: 5 });
    expect(calls).toContain('access.delete:buyer');
  });
});
