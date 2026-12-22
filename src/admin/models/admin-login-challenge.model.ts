import { Column, DataType, Model, Table } from 'sequelize-typescript';

interface ChallengeAttr {
  admin_id: number;
  token_hash: string;
  code_hash: string | null;
  attempts: number;
  sent_at: Date | null;
  expires_at: Date;
  used_at: Date | null;
  ip: string | null;
}

/**
 * Super admin kirishining ikkinchi bosqichi: parol to'g'ri bo'lgach shu yozuv
 * ochiladi va Telegramga kod yuboriladi. `login_token` (frontendga beriladi)
 * va kod bazada faqat xesh ko'rinishida saqlanadi.
 */
@Table({ tableName: 'admin_login_challenges' })
export class AdminLoginChallenge extends Model<
  AdminLoginChallenge,
  Partial<ChallengeAttr>
> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  admin_id: number;

  /** sha256(login_token) */
  @Column({ type: DataType.STRING(64), allowNull: false, unique: true })
  token_hash: string;

  /** HMAC(kod). null — raqam hali botga ulanmagan, kod yuborilmagan. */
  @Column({ type: DataType.STRING(64), allowNull: true })
  code_hash: string | null;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  attempts: number;

  @Column({ type: DataType.DATE, allowNull: true })
  sent_at: Date | null;

  @Column({ type: DataType.DATE, allowNull: false })
  expires_at: Date;

  @Column({ type: DataType.DATE, allowNull: true })
  used_at: Date | null;

  @Column({ type: DataType.STRING(64), allowNull: true })
  ip: string | null;

  declare createdAt: Date;
}
