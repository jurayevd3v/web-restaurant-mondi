import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Customer } from './customer.model';

/**
 * Mijozning bitta qurilmadagi kirishi. Telefon Telegram kodi bilan tasdiqlanganda
 * ochiladi va CUSTOMER_SESSION_DAYS (standart 30) kun amal qiladi. Token ichida
 * shu yozuvning ID si bor — yozuv bekor qilinsa token ham darhol ishlamay qoladi.
 */
@Table({
  tableName: 'customer_sessions',
  indexes: [{ fields: ['customer_id'] }],
})
export class CustomerSession extends Model<
  CustomerSession,
  Record<string, unknown>
> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @ForeignKey(() => Customer)
  @Column({ type: DataType.INTEGER, allowNull: false })
  customer_id: number;
  @BelongsTo(() => Customer, { onDelete: 'CASCADE' })
  customer: Customer;

  @Column({ type: DataType.DATE, allowNull: false })
  expires_at: Date;

  @Column({ type: DataType.DATE, allowNull: true })
  revoked_at: Date | null;

  @Column({ type: DataType.DATE, allowNull: false })
  last_used_at: Date;

  /** Mijoz "qurilmalarim" ro'yxatida tanishi uchun. */
  @Column({ type: DataType.STRING(255), allowNull: true })
  user_agent: string | null;

  @Column({ type: DataType.STRING(64), allowNull: true })
  ip: string | null;
}
