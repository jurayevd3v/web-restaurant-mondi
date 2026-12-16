import { Column, DataType, Model, Table } from 'sequelize-typescript';

/**
 * Telefon ↔ Telegram chat bog'lanishi. Mijoz botda o'z kontaktini ulashganda
 * yoziladi; raqam boshqa odamga o'tsa, u kontakt ulashishi bilan yangilanadi.
 */
@Table({ tableName: 'telegram_contacts' })
export class TelegramContactLink extends Model<
  TelegramContactLink,
  Record<string, unknown>
> {
  @Column({ type: DataType.STRING(13), primaryKey: true })
  phone: string;

  @Column({ type: DataType.STRING(32), allowNull: false })
  chat_id: string;

  @Column({ type: DataType.STRING(32), allowNull: false })
  user_id: string;

  @Column({ type: DataType.STRING(64), allowNull: true })
  username: string | null;

  @Column({ type: DataType.STRING(128), allowNull: true })
  first_name: string | null;
}
