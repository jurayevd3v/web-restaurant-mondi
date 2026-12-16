import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Saytdan buyurtma beruvchi mijoz. Telefon OTP bilan tasdiqlangandan keyin yaratiladi. */
@Table({ tableName: 'customers' })
export class Customer extends Model<Customer, Record<string, unknown>> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @Column({ type: DataType.STRING(13), allowNull: false, unique: true })
  phone: string;

  @Column({ type: DataType.STRING(150), allowNull: true })
  full_name: string | null;

  /** Soxta buyurtma bergan mijozni bloklash uchun. */
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  is_blocked: boolean;

  @Column({ type: DataType.STRING(255), allowNull: true })
  block_reason: string | null;
}
