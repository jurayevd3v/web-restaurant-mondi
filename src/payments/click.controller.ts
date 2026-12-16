import { Body, Controller, HttpCode, Logger, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/sequelize';
import { SkipThrottle } from '@nestjs/throttler';
import { createHash, timingSafeEqual } from 'crypto';
import { Sequelize } from 'sequelize-typescript';
import { PaymentStatus } from '../orders/order.constants';
import { OrdersService } from '../orders/orders.service';
import { ClickConfig, clickConfig } from './payment-config';
import { PaymentTransaction } from './payment-transaction.model';

const PROVIDER = 'click';

const E = {
  OK: [0, 'Success'],
  SIGN: [-1, 'SIGN CHECK FAILED!'],
  AMOUNT: [-2, 'Incorrect parameter amount'],
  ACTION: [-3, 'Action not found'],
  ALREADY_PAID: [-4, 'Already paid'],
  ORDER: [-5, 'User does not exist'],
  TX: [-6, 'Transaction does not exist'],
  UPDATE: [-7, 'Failed to update user'],
  REQUEST: [-8, 'Error in request from click'],
  CANCELLED: [-9, 'Transaction cancelled'],
} as const;
type Err = (typeof E)[keyof typeof E];

const str = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v) : '';

/**
 * Click Shop API. Click shu ikki manzilga so'rov yuboradi (form-urlencoded):
 *   POST /api/payments/click/prepare   (action=0)
 *   POST /api/payments/click/complete  (action=1)
 * Haqiqiylik `sign_string` (MD5) bilan tekshiriladi. Hujjat: https://docs.click.uz/
 */
@ApiTags('Payments')
@SkipThrottle()
@Controller('payments/click')
export class ClickController {
  private readonly logger = new Logger('Click');

  constructor(
    @InjectModel(PaymentTransaction)
    private readonly txs: typeof PaymentTransaction,
    private readonly orders: OrdersService,
    private readonly sequelize: Sequelize,
    private readonly config: ConfigService,
  ) {}

  private reply(body: any, err: Err, extra: Record<string, unknown> = {}) {
    if (err[0] !== 0)
      this.logger.warn(
        `action=${str(body?.action)} order=${str(body?.merchant_trans_id)}: ${err[0]} ${err[1]}`,
      );
    return {
      click_trans_id: Number(str(body?.click_trans_id)) || 0,
      merchant_trans_id: str(body?.merchant_trans_id),
      ...extra,
      error: err[0],
      error_note: err[1],
    };
  }

  /** Imzo: md5(click_trans_id + service_id + SECRET + merchant_trans_id [+ merchant_prepare_id] + amount + action + sign_time). */
  private signOk(cfg: ClickConfig, b: any, withPrepareId: boolean): boolean {
    const expected = createHash('md5')
      .update(
        str(b.click_trans_id) +
          str(b.service_id) +
          cfg.secretKey +
          str(b.merchant_trans_id) +
          (withPrepareId ? str(b.merchant_prepare_id) : '') +
          str(b.amount) +
          str(b.action) +
          str(b.sign_time),
      )
      .digest('hex');
    const given = str(b.sign_string).toLowerCase();
    return (
      given.length === expected.length &&
      timingSafeEqual(Buffer.from(given), Buffer.from(expected))
    );
  }

  /** Umumiy tekshiruvlar. Xato bo'lsa javobni, bo'lmasa buyurtma ID sini qaytaradi. */
  private precheck(
    body: any,
    action: '0' | '1',
  ): { error: Err } | { cfg: ClickConfig; orderId: number } {
    const cfg = clickConfig(this.config);
    if (!cfg || !body || typeof body !== 'object') return { error: E.REQUEST };
    if (!this.signOk(cfg, body, action === '1')) return { error: E.SIGN };
    if (str(body.service_id) !== cfg.serviceId) return { error: E.REQUEST };
    if (str(body.action) !== action) return { error: E.ACTION };
    if (!/^\d{1,20}$/.test(str(body.click_trans_id)))
      return { error: E.REQUEST };
    const orderId = Number(str(body.merchant_trans_id));
    if (
      !/^\d{1,10}$/.test(str(body.merchant_trans_id)) ||
      orderId <= 0 ||
      orderId > 2_147_483_647
    ) {
      return { error: E.ORDER };
    }
    return { cfg, orderId };
  }

  private amountOk(body: any, total: number): boolean {
    const amount = Number(str(body.amount));
    return Number.isFinite(amount) && Math.abs(amount - total) < 0.01;
  }

  @ApiExcludeEndpoint()
  @HttpCode(200)
  @Post('prepare')
  async prepare(@Body() body: any) {
    try {
      const pre = this.precheck(body, '0');
      if ('error' in pre) return this.reply(body, pre.error);

      return await this.sequelize.transaction(async (t) => {
        const order = await this.orders.findById(pre.orderId, t);
        if (!order) return this.reply(body, E.ORDER);
        if (!this.amountOk(body, order.total))
          return this.reply(body, E.AMOUNT);
        if (order.payment_status === PaymentStatus.PAID)
          return this.reply(body, E.ALREADY_PAID);
        if (!this.orders.isPayable(order, PROVIDER))
          return this.reply(body, E.CANCELLED);

        const [tx] = await this.txs.findOrCreate({
          where: {
            provider: PROVIDER,
            provider_tx_id: str(body.click_trans_id),
          },
          defaults: {
            provider: PROVIDER,
            provider_tx_id: str(body.click_trans_id),
            order_id: order.id,
            amount: String(order.total * 100),
            state: 1,
            provider_time: String(Date.now()),
            create_time: String(Date.now()),
          },
          transaction: t,
        });
        if (tx.order_id !== order.id) return this.reply(body, E.REQUEST);
        if (tx.state === 2) return this.reply(body, E.ALREADY_PAID);
        if (tx.state < 0) return this.reply(body, E.CANCELLED);
        return this.reply(body, E.OK, { merchant_prepare_id: tx.id });
      });
    } catch (e) {
      this.logger.error('prepare: ichki xato', (e as Error).stack);
      return this.reply(body, E.UPDATE);
    }
  }

  @ApiExcludeEndpoint()
  @HttpCode(200)
  @Post('complete')
  async complete(@Body() body: any) {
    try {
      const pre = this.precheck(body, '1');
      if ('error' in pre) return this.reply(body, pre.error);
      const prepareId = Number(str(body.merchant_prepare_id));

      return await this.sequelize.transaction(async (t) => {
        const order = await this.orders.findById(pre.orderId, t);
        if (!order) return this.reply(body, E.ORDER);
        const tx =
          Number.isInteger(prepareId) &&
          prepareId > 0 &&
          prepareId <= 2_147_483_647
            ? await this.txs.findOne({
                where: {
                  id: prepareId,
                  provider: PROVIDER,
                  order_id: order.id,
                  provider_tx_id: str(body.click_trans_id),
                },
                transaction: t,
                lock: t.LOCK.UPDATE,
              })
            : null;
        if (!tx) return this.reply(body, E.TX);
        if (!this.amountOk(body, order.total))
          return this.reply(body, E.AMOUNT);
        if (tx.state === 2) return this.reply(body, E.ALREADY_PAID);
        if (tx.state < 0) return this.reply(body, E.CANCELLED);

        // Click tomonida to'lov amalga oshmadi — tranzaksiya bekor qilinadi
        if (Number(str(body.error)) < 0) {
          await tx.update(
            { state: -1, reason: 3, cancel_time: String(Date.now()) },
            { transaction: t },
          );
          return this.reply(body, E.CANCELLED);
        }
        if (!this.orders.isPayable(order, PROVIDER)) {
          return this.reply(
            body,
            order.payment_status === PaymentStatus.PAID
              ? E.ALREADY_PAID
              : E.CANCELLED,
          );
        }
        await tx.update(
          { state: 2, perform_time: String(Date.now()) },
          { transaction: t },
        );
        await this.orders.markPaid(order.id, PROVIDER, t);
        return this.reply(body, E.OK, { merchant_confirm_id: tx.id });
      });
    } catch (e) {
      this.logger.error('complete: ichki xato', (e as Error).stack);
      return this.reply(body, E.UPDATE);
    }
  }
}
