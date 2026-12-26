import { Column, DataType, Model, Table } from 'sequelize-typescript';
import { StaffStamp } from '../admin/staff-stamp';

export const ORDERING_CHANNELS = [
  'delivery',
  'pickup',
  'dine_in',
  'booking',
] as const;
/** Shu jadvaldagi alohida qator: kafe Tez Yetkazning o'zida pauzadami. */
export const PARTNER_CHANNEL = 'tez_yetkaz';
export type OrderingChannel = (typeof ORDERING_CHANNELS)[number];

/** Qabul qilish holati: har bir xizmat uchun bitta qator. Qator yo'q bo'lsa — ochiq. */
@Table({ tableName: 'ordering_channels' })
export class OrderingState extends Model<
  OrderingState,
  Record<string, unknown>
> {
  @Column({ type: DataType.STRING(20), primaryKey: true })
  channel: OrderingChannel | typeof PARTNER_CHANNEL;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  is_open: boolean;

  /** Yopiq bo'lsa, shu vaqtda o'zi ochiladi. null — xodim ochguncha yopiq. */
  @Column({ type: DataType.DATE, allowNull: true })
  reopen_at: Date | null;

  @Column({ type: DataType.STRING(200), allowNull: true })
  message_uz: string | null;

  @Column({ type: DataType.STRING(200), allowNull: true })
  message_ru: string | null;

  @Column({ type: DataType.JSONB, allowNull: true })
  updated_by: StaffStamp | null;
}
