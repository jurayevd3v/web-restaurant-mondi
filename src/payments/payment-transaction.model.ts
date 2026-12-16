import { Column, DataType, Model, Table } from 'sequelize-typescript';

/**
 * To'lov provayderi (Payme / Click) tranzaksiyasi.
 * state: 1 — yaratilgan, 2 — bajarilgan, -1 — bajarilmasdan bekor, -2 — bajarilgach bekor (qaytarilgan).
 */
@Table({
  tableName: 'payment_transactions',
  indexes: [
    { unique: true, fields: ['provider', 'provider_tx_id'] },
    { fields: ['order_id'] },
  ],
})
export class PaymentTransaction extends Model<
  PaymentTransaction,
  Record<string, unknown>
> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  /** payme | click */
  @Column({ type: DataType.STRING(10), allowNull: false })
  provider: string;

  @Column({ type: DataType.STRING(64), allowNull: false })
  provider_tx_id: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  order_id: number;

  /** Summa tiyinda (so'm × 100). */
  @Column({ type: DataType.BIGINT, allowNull: false })
  amount: string;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 })
  state: number;

  /** Provayder tomonidagi yaratilish vaqti (ms) — Payme GetStatement shu bo'yicha saralaydi. */
  @Column({ type: DataType.BIGINT, allowNull: false, defaultValue: 0 })
  provider_time: string;

  @Column({ type: DataType.BIGINT, allowNull: false, defaultValue: 0 })
  create_time: string;

  @Column({ type: DataType.BIGINT, allowNull: false, defaultValue: 0 })
  perform_time: string;

  @Column({ type: DataType.BIGINT, allowNull: false, defaultValue: 0 })
  cancel_time: string;

  @Column({ type: DataType.INTEGER, allowNull: true })
  reason: number | null;
}
