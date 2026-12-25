import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** page — sahifa ochildi, dish — taom sahifasi, cart — savatga, checkout — rasmiylashtirish, order — buyurtma. */
export const SITE_EVENTS = [
  'page',
  'dish',
  'cart',
  'checkout',
  'order',
] as const;
export const DEVICES = ['mobile', 'tablet', 'desktop'] as const;
export const LANGS = ['uz', 'ru'] as const;

/** Saytdagi harakat. IP, telefon va ism saqlanmaydi: `visitor_id` — brauzerdagi tasodifiy raqam. */
@Table({
  tableName: 'site_events',
  updatedAt: false,
  indexes: [{ fields: ['createdAt'] }, { fields: ['visitor_id', 'createdAt'] }],
})
export class SiteEvent extends Model<SiteEvent, Record<string, unknown>> {
  @Column({ type: DataType.BIGINT, autoIncrement: true, primaryKey: true })
  id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  visitor_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  session_id: string;

  @Column({ type: DataType.STRING(10), allowNull: false })
  type: string;

  /** Faqat dish va cart da. Menyuga bog'lanmagan: taom o'chirilsa ham yozuv qoladi. */
  @Column({ type: DataType.INTEGER, allowNull: true })
  menu_id: number | null;

  @Column({ type: DataType.STRING(10), allowNull: false })
  device: string;

  @Column({ type: DataType.STRING(2), allowNull: false })
  lang: string;
}
