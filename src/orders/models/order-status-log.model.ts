import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Order } from './order.model';

/** Kim, qachon, qaysi holatga o'tkazgani — nizoli holatlar uchun iz. */
@Table({
  tableName: 'order_status_logs',
  indexes: [{ fields: ['order_id'] }],
  updatedAt: false,
})
export class OrderStatusLog extends Model<
  OrderStatusLog,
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

  /** staff | customer | system | payment | partner */
  @Column({ type: DataType.STRING(20), allowNull: false })
  actor_type: string;

  @Column({ type: DataType.INTEGER, allowNull: true })
  actor_id: number | null;

  @Column({ type: DataType.STRING(255), allowNull: true })
  note: string | null;
}
