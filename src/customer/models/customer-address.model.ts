import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Customer } from './customer.model';

/** Mijozning saqlangan yetkazish manzili ("Uy", "Ish" ...). */
@Table({
  tableName: 'customer_addresses',
  indexes: [{ fields: ['customer_id'] }],
})
export class CustomerAddress extends Model<
  CustomerAddress,
  Record<string, unknown>
> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @ForeignKey(() => Customer)
  @Column({ type: DataType.INTEGER, allowNull: false })
  customer_id: number;
  @BelongsTo(() => Customer, { onDelete: 'CASCADE' })
  customer: Customer;

  @Column({ type: DataType.STRING(50), allowNull: false })
  title: string;

  @Column({ type: DataType.STRING(500), allowNull: false })
  address: string;

  @Column({ type: DataType.DOUBLE, allowNull: false })
  lat: number;

  @Column({ type: DataType.DOUBLE, allowNull: false })
  lng: number;
}
