import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Kafedagi planshet. Uning kaliti faqat `/tablet` so'rovlariga yaraydi. */
@Table({ tableName: 'tablets' })
export class Tablet extends Model<Tablet, Record<string, unknown>> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @Column({ type: DataType.STRING(60), allowNull: false })
  name: string;

  /** Kalitning SHA-256 izi: kalitning o'zi bazada saqlanmaydi. */
  @Column({ type: DataType.STRING(64), allowNull: false, unique: true })
  token_hash: string;

  /** false — planshet yo'qolgan yoki almashtirilgan, kaliti ishlamaydi. */
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  is_active: boolean;

  @Column({ type: DataType.INTEGER, allowNull: true })
  version_code: number | null;

  @Column({ type: DataType.DATE, allowNull: true })
  last_seen_at: Date | null;
}
