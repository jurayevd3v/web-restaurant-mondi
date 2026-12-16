import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Order } from './order.model';

/** Buyurtma satri. Nom va narx buyurtma paytidagi holatda saqlanadi (menyu keyin o'zgarsa ham). */
@Table({ tableName: 'order_items', indexes: [{ fields: ['order_id'] }] })
export class OrderItem extends Model<OrderItem, Record<string, unknown>> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @ForeignKey(() => Order)
  @Column({ type: DataType.INTEGER, allowNull: false })
  order_id: number;
  @BelongsTo(() => Order, { onDelete: 'CASCADE' })
  order: Order;

  /** Menyudagi taom (taom o'chirilsa ham satr qoladi). */
  @Column({ type: DataType.INTEGER, allowNull: true })
  menu_id: number | null;

  @Column({ type: DataType.STRING(255), allowNull: false })
  name: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  price: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  quantity: number;
}
