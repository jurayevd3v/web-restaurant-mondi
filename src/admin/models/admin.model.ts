import { Column, DataType, Model, Table } from 'sequelize-typescript';

interface AdminAttr {
  name: string;
  phone: string;
  hashed_password: string;
  hashed_refresh_token: string | null;
  role: string;
  token_version: number;
  failed_attempts: number;
  locked_until: Date | null;
  is_active: boolean;
}

/** Hech qachon API javobiga chiqmaydigan maydonlar. */
const HIDDEN_FIELDS = [
  'hashed_password',
  'hashed_refresh_token',
  'token_version',
  'failed_attempts',
  'locked_until',
] as const;

@Table({ tableName: 'admin' })
export class Admin extends Model<Admin, Partial<AdminAttr>> {
  @Column({
    type: DataType.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  })
  id: number;

  @Column({
    type: DataType.STRING,
  })
  name: string;

  @Column({
    type: DataType.STRING,
  })
  phone: string;

  @Column({
    type: DataType.STRING,
  })
  hashed_password: string;

  /** Amaldagi refresh tokenning `jti` si (sha256). Token o'zi saqlanmaydi. */
  @Column({
    type: DataType.STRING,
  })
  hashed_refresh_token: string | null;

  @Column({
    type: DataType.STRING,
  })
  role: string;

  /** Oshirilsa, shu admin uchun berilgan barcha access tokenlar bekor bo'ladi. */
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 0,
  })
  token_version: number;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 0,
  })
  failed_attempts: number;

  @Column({
    type: DataType.DATE,
    allowNull: true,
  })
  locked_until: Date | null;

  /** false bo'lsa xodim tizimga kira olmaydi (o'chirmasdan bloklash). */
  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  })
  is_active: boolean;

  toJSON() {
    const values: Record<string, unknown> = { ...this.get() };
    for (const field of HIDDEN_FIELDS) delete values[field];
    return values;
  }
}
