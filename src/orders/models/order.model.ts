import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { Admin } from '../../admin/models/admin.model';
import { Customer } from '../../customer/models/customer.model';
import { OrderItem } from './order-item.model';
import { OrderStatusLog } from './order-status-log.model';

@Table({
  tableName: 'orders',
  indexes: [
    { fields: ['status', 'createdAt'] },
    { fields: ['customer_id', 'createdAt'] },
    { fields: ['courier_id', 'status'] },
    { unique: true, fields: ['source', 'external_id'] },
    { unique: true, fields: ['track_token'] },
  ],
})
export class Order extends Model<Order, Record<string, unknown>> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  /** site | tez_yetkaz */
  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'site' })
  source: string;

  /** Hamkor tizimidagi buyurtma raqami (takror yuborilsa ikkinchi marta yaratilmaydi). */
  @Column({ type: DataType.STRING(64), allowNull: true })
  external_id: string | null;

  /** Mijoz buyurtma holatini tokensiz kuzatishi uchun taxmin qilib bo'lmaydigan kalit. */
  @Column({ type: DataType.STRING(48), allowNull: false })
  track_token: string;

  @ForeignKey(() => Customer)
  @Column({ type: DataType.INTEGER, allowNull: true })
  customer_id: number | null;
  @BelongsTo(() => Customer, { onDelete: 'SET NULL' })
  customer: Customer;

  /** delivery | pickup | dine_in */
  @Column({ type: DataType.STRING(20), allowNull: false })
  type: string;

  @Column({
    type: DataType.STRING(20),
    allowNull: false,
    defaultValue: 'pending',
  })
  status: string;

  @Column({ type: DataType.STRING(150), allowNull: false })
  customer_name: string;

  @Column({ type: DataType.STRING(20), allowNull: false })
  customer_phone: string;

  @Column({ type: DataType.STRING(500), allowNull: true })
  address: string | null;

  @Column({ type: DataType.DOUBLE, allowNull: true })
  lat: number | null;

  @Column({ type: DataType.DOUBLE, allowNull: true })
  lng: number | null;

  /** null — imkon qadar tezroq. */
  @Column({ type: DataType.DATE, allowNull: true })
  scheduled_at: Date | null;

  @Column({ type: DataType.STRING(500), allowNull: true })
  comment: string | null;

  /** cash | card_on_delivery | payme | click */
  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'cash' })
  payment_method: string;

  /** unpaid | paid | refund_required | refunded */
  @Column({
    type: DataType.STRING(20),
    allowNull: false,
    defaultValue: 'unpaid',
  })
  payment_status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  paid_at: Date | null;

  /** Summalar butun so'mda. */
  @Column({ type: DataType.INTEGER, allowNull: false })
  items_total: number;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  delivery_fee: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  total: number;

  @ForeignKey(() => Admin)
  @Column({ type: DataType.INTEGER, allowNull: true })
  courier_id: number | null;
  @BelongsTo(() => Admin, { onDelete: 'SET NULL' })
  courier: Admin;

  @Column({ type: DataType.STRING(255), allowNull: true })
  cancel_reason: string | null;

  @Column({ type: DataType.INTEGER, allowNull: true })
  reservation_id: number | null;

  @HasMany(() => OrderItem, { onDelete: 'CASCADE' })
  items: OrderItem[];

  @HasMany(() => OrderStatusLog, { onDelete: 'CASCADE' })
  history: OrderStatusLog[];
}
