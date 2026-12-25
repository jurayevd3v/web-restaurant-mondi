import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Order } from './order.model';

export const DispatchStatus = {
  /** Yuborish navbatida (yoki xatodan keyin qayta urinish kutilmoqda). */
  QUEUED: 'queued',
  /** So'rov hozir ketmoqda. */
  SENDING: 'sending',
  /** Tez Yetkaz qabul qildi. */
  SENT: 'sent',
  /** Yuborilmadi — xodim aralashuvi kerak. */
  FAILED: 'failed',
  /** Tez Yetkaz manzili .env da yo'q — xodim o'zi hal qiladi. */
  NOT_CONFIGURED: 'not_configured',
  /** Yuborilmasdan oldin buyurtma bekor qilindi. */
  CANCELLED: 'cancelled',
} as const;

/** Tez Yetkazga yuborilgan yetkazib berish buyurtmasi (har buyurtmaga bittadan). */
@Table({
  tableName: 'order_dispatches',
  indexes: [
    { unique: true, fields: ['order_id'] },
    { fields: ['status', 'next_attempt_at'] },
  ],
})
export class OrderDispatch extends Model<
  OrderDispatch,
  Record<string, unknown>
> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @ForeignKey(() => Order)
  @Column({ type: DataType.INTEGER, allowNull: false })
  order_id: number;
  @BelongsTo(() => Order, { onDelete: 'CASCADE' })
  order: Order;

  @Column({ type: DataType.STRING(20), allowNull: false })
  status: string;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  attempts: number;

  @Column({ type: DataType.DATE, allowNull: true })
  next_attempt_at: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  sent_at: Date | null;

  @Column({ type: DataType.STRING(255), allowNull: true })
  last_error: string | null;

  /** Tez Yetkaz tizimidagi raqam (javobida qaytarsa). */
  @Column({ type: DataType.STRING(64), allowNull: true })
  external_id: string | null;

  /** Yuborilgan buyurtma kafeda bekor qilinsa: sent — xabar berildi, call_required — qo'ng'iroq qilish kerak. */
  @Column({ type: DataType.STRING(20), allowNull: true })
  cancel_state: string | null;

  /** Tez Yetkazdagi holat: new | assigned | onway | delivered | cancelled. */
  @Column({ type: DataType.STRING(20), allowNull: true })
  partner_status: string | null;

  /** Oxirgi qabul qilingan hodisa vaqti (ularning soati) — eskirgani yangisini bosmasligi uchun. */
  @Column({ type: DataType.DATE, allowNull: true })
  partner_event_at: Date | null;

  /** Taxminan necha daqiqada yetib borishi. */
  @Column({ type: DataType.INTEGER, allowNull: true })
  eta_min: number | null;

  /** Holat oxirgi marta GET bilan tekshirilgan vaqt. */
  @Column({ type: DataType.DATE, allowNull: true })
  last_checked_at: Date | null;

  @Column({ type: DataType.STRING(100), allowNull: true })
  courier_name: string | null;

  @Column({ type: DataType.STRING(20), allowNull: true })
  courier_phone: string | null;

  /** Tez Yetkaz oxirgi marta webhook yuborgan vaqt. */
  @Column({ type: DataType.DATE, allowNull: true })
  last_callback_at: Date | null;
}
