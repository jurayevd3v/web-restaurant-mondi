import { Body, Controller, HttpCode, Logger, Post, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/sequelize';
import { SkipThrottle } from '@nestjs/throttler';
import { createHash, timingSafeEqual } from 'crypto';
import { Request } from 'express';
import { Op, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { OrdersService } from '../orders/orders.service';
import { paymeConfig } from './payment-config';
import { PaymentTransaction } from './payment-transaction.model';

const PROVIDER = 'payme';
/** Tranzaksiya yaratilgandan keyin 12 soat ichida bajarilmasa bekor bo'ladi. */
const TIMEOUT_MS = 43_200_000;

const E = {
  NOT_POST: -32300,
  PARSE: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  AUTH: -32504,
  INTERNAL: -32400,
  WRONG_AMOUNT: -31001,
  TX_NOT_FOUND: -31003,
  CANT_CANCEL: -31007,
  CANT_PERFORM: -31008,
  /** account (buyurtma) xatolari: -31050..-31099 */
  ORDER_NOT_FOUND: -31050,
  ORDER_NOT_PAYABLE: -31051,
  ORDER_BUSY: -31099,
} as const;

class PaymeError extends Error {
  constructor(
    readonly code: number,
    readonly text: { uz: string; ru: string; en: string },
    readonly data?: string,
  ) {
    super(text.en);
  }
}

const msg = (uz: string, ru: string, en: string) => ({ uz, ru, en });
const digest = (v: string) => createHash('sha256').update(v).digest();

/**
 * Payme Merchant API (JSON-RPC 2.0). Payme shu manzilga so'rov yuboradi:
 *   POST /api/payments/payme
 * Javob HAR DOIM HTTP 200 — xato ham `error` obyekti ichida qaytadi.
 * Hujjat: https://developer.help.paycom.uz/
 */
@ApiTags('Payments')
@SkipThrottle()
@Controller('payments/payme')
export class PaymeController {
  private readonly logger = new Logger('Payme');

  constructor(
    @InjectModel(PaymentTransaction)
    private readonly txs: typeof PaymentTransaction,
    private readonly orders: OrdersService,
    private readonly sequelize: Sequelize,
    private readonly config: ConfigService,
  ) {}

  @ApiExcludeEndpoint()
  @HttpCode(200)
  @Post()
  async handle(@Req() req: Request, @Body() body: any) {
    const id = body && typeof body === 'object' ? body.id ?? null : null;
    try {
      this.authorize(req);
      if (
        !body ||
        typeof body !== 'object' ||
        typeof body.method !== 'string' ||
        typeof body.params !== 'object' ||
        body.params === null
      ) {
        throw new PaymeError(
          E.INVALID_REQUEST,
          msg("So'rov noto'g'ri", 'Неверный запрос', 'Invalid request'),
        );
      }
      const p = body.params;
      let result: unknown;
      switch (body.method) {
        case 'CheckPerformTransaction':
          await this.checkPerform(p);
          result = { allow: true };
          break;
        case 'CreateTransaction':
          result = await this.create(p);
          break;
        case 'PerformTransaction':
          result = await this.perform(p);
          break;
        case 'CancelTransaction':
          result = await this.cancel(p);
          break;
        case 'CheckTransaction':
          result = await this.check(p);
          break;
        case 'GetStatement':
          result = await this.statement(p);
          break;
        default:
          throw new PaymeError(
            E.METHOD_NOT_FOUND,
            msg('Metod topilmadi', 'Метод не найден', 'Method not found'),
            body.method,
          );
      }
      return { result, id };
    } catch (e) {
      if (e instanceof PaymeError) {
        if (e.code !== E.AUTH)
          this.logger.warn(`${body?.method ?? '-'}: ${e.code} ${e.message}`);
        return {
          error: { code: e.code, message: e.text, data: e.data ?? null },
          id,
        };
      }
      this.logger.error(
        `${body?.method ?? '-'}: ichki xato`,
        (e as Error).stack,
      );
      return {
        error: {
          code: E.INTERNAL,
          message: msg('Ichki xato', 'Внутренняя ошибка', 'Internal error'),
          data: null,
        },
        id,
      };
    }
  }

  // ---------- Avtorizatsiya ----------

  private authorize(req: Request) {
    const cfg = paymeConfig(this.config);
    const denied = new PaymeError(
      E.AUTH,
      msg("Ruxsat yo'q", 'Недостаточно привилегий', 'Insufficient privileges'),
    );
    if (!cfg) throw denied;

    const allowed = (this.config.get<string>('PAYME_ALLOWED_IPS') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowed.length && !allowed.includes(req.ip)) {
      this.logger.warn(`Ruxsat etilmagan IP: ${req.ip}`);
      throw denied;
    }
    const [scheme, encoded] = (req.headers.authorization ?? '').split(' ');
    const given =
      scheme === 'Basic' && encoded
        ? Buffer.from(encoded, 'base64').toString()
        : '';
    if (!timingSafeEqual(digest(given), digest(`Paycom:${cfg.key}`)))
      throw denied;
  }

  // ---------- Metodlar ----------

  private orderId(account: any): number {
    const raw = account?.order_id;
    const id = Number(raw);
    if (
      (typeof raw !== 'string' && typeof raw !== 'number') ||
      !Number.isInteger(id) ||
      id <= 0 ||
      id > 2_147_483_647
    ) {
      throw new PaymeError(
        E.ORDER_NOT_FOUND,
        msg('Buyurtma topilmadi', 'Заказ не найден', 'Order not found'),
        'order_id',
      );
    }
    return id;
  }

  /** Buyurtma bor, summa to'g'ri va to'lovni kutmoqda ekanini tekshiradi. */
  private async checkPerform(p: any, t?: Transaction, ownTxId?: string) {
    const orderId = this.orderId(p.account);
    const order = await this.orders.findById(orderId, t);
    if (!order) {
      throw new PaymeError(
        E.ORDER_NOT_FOUND,
        msg('Buyurtma topilmadi', 'Заказ не найден', 'Order not found'),
        'order_id',
      );
    }
    if (!Number.isInteger(p.amount) || p.amount !== order.total * 100) {
      throw new PaymeError(
        E.WRONG_AMOUNT,
        msg("Summa noto'g'ri", 'Неверная сумма', 'Incorrect amount'),
      );
    }
    if (!this.orders.isPayable(order, PROVIDER)) {
      throw new PaymeError(
        E.ORDER_NOT_PAYABLE,
        msg(
          "Buyurtma to'lov uchun mavjud emas",
          'Заказ недоступен для оплаты',
          'Order is not available for payment',
        ),
        'order_id',
      );
    }
    const busy = await this.txs.findOne({
      where: {
        provider: PROVIDER,
        order_id: orderId,
        state: 1,
        provider_time: { [Op.gt]: String(Date.now() - TIMEOUT_MS) },
        ...(ownTxId ? { provider_tx_id: { [Op.ne]: ownTxId } } : {}),
      },
      transaction: t,
    });
    if (busy) {
      throw new PaymeError(
        E.ORDER_BUSY,
        msg(
          "Buyurtma uchun to'lov allaqachon boshlangan",
          'По заказу уже есть активная оплата',
          'Order already has an active payment',
        ),
        'order_id',
      );
    }
    return order;
  }

  private txId(p: any): string {
    if (typeof p.id !== 'string' || !/^[0-9a-zA-Z]{1,64}$/.test(p.id)) {
      throw new PaymeError(
        E.TX_NOT_FOUND,
        msg(
          'Tranzaksiya topilmadi',
          'Транзакция не найдена',
          'Transaction not found',
        ),
      );
    }
    return p.id;
  }

  private notFound() {
    return new PaymeError(
      E.TX_NOT_FOUND,
      msg(
        'Tranzaksiya topilmadi',
        'Транзакция не найдена',
        'Transaction not found',
      ),
    );
  }

  private cantPerform() {
    return new PaymeError(
      E.CANT_PERFORM,
      msg(
        "Amalni bajarib bo'lmaydi",
        'Невозможно выполнить операцию',
        'Unable to perform operation',
      ),
    );
  }

  private expired(tx: PaymentTransaction) {
    return Date.now() - Number(tx.provider_time) > TIMEOUT_MS;
  }

  private async create(p: any) {
    const id = this.txId(p);
    if (!Number.isInteger(p.time) || p.time <= 0) {
      throw new PaymeError(
        E.INVALID_REQUEST,
        msg("So'rov noto'g'ri", 'Неверный запрос', 'Invalid request'),
      );
    }
    return this.sequelize
      .transaction(async (t) => {
        const existing = await this.txs.findOne({
          where: { provider: PROVIDER, provider_tx_id: id },
          transaction: t,
          lock: t.LOCK.UPDATE,
        });
        if (existing) {
          if (existing.state !== 1) throw this.cantPerform();
          if (this.expired(existing)) {
            await existing.update(
              { state: -1, reason: 4, cancel_time: String(Date.now()) },
              { transaction: t },
            );
            // Bekor qilish saqlanishi uchun xato tranzaksiyadan tashqarida qaytariladi
            return { __error: this.cantPerform() };
          }
          return this.createResult(existing);
        }
        if (Date.now() - p.time > TIMEOUT_MS) throw this.cantPerform();
        // findById qatorni qulflaydi: bitta buyurtmaga ikki tranzaksiya parallel yaratilmaydi
        const order = await this.checkPerform(p, t, id);
        const tx = await this.txs.create(
          {
            provider: PROVIDER,
            provider_tx_id: id,
            order_id: order.id,
            amount: String(p.amount),
            state: 1,
            provider_time: String(p.time),
            create_time: String(Date.now()),
          },
          { transaction: t },
        );
        return this.createResult(tx);
      })
      .then((r: any) => {
        if (r?.__error) throw r.__error;
        return r;
      });
  }

  private createResult(tx: PaymentTransaction) {
    return {
      create_time: Number(tx.create_time),
      transaction: String(tx.id),
      state: tx.state,
    };
  }

  private async perform(p: any) {
    const id = this.txId(p);
    return this.sequelize
      .transaction(async (t) => {
        const tx = await this.txs.findOne({
          where: { provider: PROVIDER, provider_tx_id: id },
          transaction: t,
          lock: t.LOCK.UPDATE,
        });
        if (!tx) throw this.notFound();
        if (tx.state === 2) return this.performResult(tx);
        if (tx.state !== 1) throw this.cantPerform();
        const order = await this.orders.findById(tx.order_id, t);
        if (
          this.expired(tx) ||
          !order ||
          !this.orders.isPayable(order, PROVIDER) ||
          Number(tx.amount) !== order.total * 100
        ) {
          await tx.update(
            {
              state: -1,
              reason: this.expired(tx) ? 4 : 3,
              cancel_time: String(Date.now()),
            },
            { transaction: t },
          );
          return { __error: this.cantPerform() };
        }
        await tx.update(
          { state: 2, perform_time: String(Date.now()) },
          { transaction: t },
        );
        await this.orders.markPaid(order.id, PROVIDER, t);
        return this.performResult(tx);
      })
      .then((r: any) => {
        if (r?.__error) throw r.__error;
        return r;
      });
  }

  private performResult(tx: PaymentTransaction) {
    return {
      transaction: String(tx.id),
      perform_time: Number(tx.perform_time),
      state: tx.state,
    };
  }

  private async cancel(p: any) {
    const id = this.txId(p);
    const reason = Number.isInteger(p.reason) ? p.reason : null;
    return this.sequelize.transaction(async (t) => {
      const tx = await this.txs.findOne({
        where: { provider: PROVIDER, provider_tx_id: id },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!tx) throw this.notFound();
      if (tx.state === 1) {
        await tx.update(
          { state: -1, reason, cancel_time: String(Date.now()) },
          { transaction: t },
        );
      } else if (tx.state === 2) {
        // To'langan buyurtma: mijozga topshirilgan bo'lsa pulni qaytarib bo'lmaydi
        const ok = await this.orders.markRefunded(tx.order_id, PROVIDER, t);
        if (!ok) {
          throw new PaymeError(
            E.CANT_CANCEL,
            msg(
              "Buyurtma bajarilgan, bekor qilib bo'lmaydi",
              'Заказ выполнен, отмена невозможна',
              'Order completed, cannot cancel',
            ),
          );
        }
        await tx.update(
          { state: -2, reason, cancel_time: String(Date.now()) },
          { transaction: t },
        );
      }
      return {
        transaction: String(tx.id),
        cancel_time: Number(tx.cancel_time),
        state: tx.state,
      };
    });
  }

  private async check(p: any) {
    const tx = await this.txs.findOne({
      where: { provider: PROVIDER, provider_tx_id: this.txId(p) },
    });
    if (!tx) throw this.notFound();
    return {
      create_time: Number(tx.create_time),
      perform_time: Number(tx.perform_time),
      cancel_time: Number(tx.cancel_time),
      transaction: String(tx.id),
      state: tx.state,
      reason: tx.reason,
    };
  }

  private async statement(p: any) {
    if (!Number.isInteger(p.from) || !Number.isInteger(p.to)) {
      throw new PaymeError(
        E.INVALID_REQUEST,
        msg("So'rov noto'g'ri", 'Неверный запрос', 'Invalid request'),
      );
    }
    const txs = await this.txs.findAll({
      where: {
        provider: PROVIDER,
        provider_time: { [Op.between]: [String(p.from), String(p.to)] },
      },
      order: [['provider_time', 'ASC']],
      limit: 5000,
    });
    return {
      transactions: txs.map((tx) => ({
        id: tx.provider_tx_id,
        time: Number(tx.provider_time),
        amount: Number(tx.amount),
        account: { order_id: String(tx.order_id) },
        create_time: Number(tx.create_time),
        perform_time: Number(tx.perform_time),
        cancel_time: Number(tx.cancel_time),
        transaction: String(tx.id),
        state: tx.state,
        reason: tx.reason,
      })),
    };
  }
}
