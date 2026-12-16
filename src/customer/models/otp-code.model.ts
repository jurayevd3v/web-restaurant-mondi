import { Column, DataType, Model, Table } from 'sequelize-typescript';

/**
 * Bir martalik tasdiqlash kodi. Kodning o'zi saqlanmaydi — faqat HMAC.
 * Bitta tasdiqlangan kod bitta buyurtma yoki bitta bron uchun ishlatiladi (consumed_at).
 */
@Table({
  tableName: 'otp_codes',
  indexes: [{ fields: ['phone', 'createdAt'] }],
})
export class OtpCode extends Model<OtpCode, Record<string, unknown>> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @Column({ type: DataType.STRING(13), allowNull: false })
  phone: string;

  /** null — mijoz hali botga ulanmagan, kod kontakt ulashilganda yaratiladi. */
  @Column({ type: DataType.STRING(64), allowNull: true })
  code_hash: string | null;

  @Column({ type: DataType.DATE, allowNull: false })
  expires_at: Date;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  attempts: number;

  @Column({ type: DataType.DATE, allowNull: true })
  sent_at: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  verified_at: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  consumed_at: Date | null;

  @Column({ type: DataType.STRING(64), allowNull: true })
  ip: string | null;
}
