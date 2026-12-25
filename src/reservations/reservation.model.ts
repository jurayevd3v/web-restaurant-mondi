import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Customer } from '../customer/models/customer.model';
import { HallItem } from '../halls/hall.model';

export const ReservationStatus = {
  /** Kutilmoqda: operator hali tasdiqlamagan. */
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  /** Mehmon stolda o'tiribdi: operator bo'shatmaguncha stol band. */
  SEATED: 'seated',
  /** Mehmon ketdi, stol bo'shadi. */
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  /** Mehmon kelmadi. */
  NO_SHOW: 'no_show',
} as const;
export const RESERVATION_STATUSES = Object.values(ReservationStatus);

/** Amalni bajargan xodim: akkaunt keyin o'zgarsa ham o'sha paytdagi ism va rol qoladi. */
export interface ReservationStaff {
  id: number;
  name: string;
  role: string;
}

@Table({
  tableName: 'reservations',
  indexes: [
    { fields: ['reserved_at'] },
    { fields: ['customer_id'] },
    { fields: ['status'] },
  ],
})
export class Reservation extends Model<Reservation, Record<string, unknown>> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @ForeignKey(() => Customer)
  @Column({ type: DataType.INTEGER, allowNull: true })
  customer_id: number | null;
  @BelongsTo(() => Customer, { onDelete: 'SET NULL' })
  customer: Customer;

  @Column({ type: DataType.STRING(150), allowNull: false })
  customer_name: string;

  @Column({ type: DataType.STRING(20), allowNull: false })
  customer_phone: string;

  @Column({ type: DataType.DATE, allowNull: false })
  reserved_at: Date;

  @Column({ type: DataType.INTEGER, allowNull: false })
  guests: number;

  @Column({ type: DataType.STRING(500), allowNull: true })
  comment: string | null;

  @Column({
    type: DataType.STRING(20),
    allowNull: false,
    defaultValue: 'pending',
  })
  status: string;

  /** Zal rejasidagi stol (indeksi va eski bazadagi ustuni: db-migrations). Stol yoki zal o'chirilsa null bo'ladi, table_label matni qoladi. */
  @ForeignKey(() => HallItem)
  @Column({ type: DataType.INTEGER, allowNull: true })
  table_id: number | null;
  @BelongsTo(() => HallItem, { onDelete: 'SET NULL' })
  table: HallItem | null;

  /** Operator belgilaydigan stol (masalan "5-stol, deraza yonida"). */
  @Column({ type: DataType.STRING(100), allowNull: true })
  table_label: string | null;

  @Column({ type: DataType.STRING(255), allowNull: true })
  staff_note: string | null;

  /** Bronni qo'lda qo'shgan xodim; saytdan kelgan bronda null. */
  @Column({ type: DataType.JSONB, allowNull: true })
  created_by: ReservationStaff | null;

  /** Mehmonni stolga o'tqazgan xodim. */
  @Column({ type: DataType.JSONB, allowNull: true })
  seated_by: ReservationStaff | null;

  /** Oldindan buyurtma qilingan taomlar (orders.id). */
  @Column({ type: DataType.INTEGER, allowNull: true })
  order_id: number | null;

  /** Qayerdan kelgan: saytdagi bronda mijoz akkaunti bo'ladi, xodim qo'shganida — yo'q. */
  get source(): 'site' | 'staff' {
    return this.created_by || !this.customer_id ? 'staff' : 'site';
  }
}
