import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Sayt bezagi sozlamalari — bitta qator (id = 1). Mavzuni frontend tanlaydi. */
@Table({ tableName: 'site_theme' })
export class SiteTheme extends Model<SiteTheme, Record<string, unknown>> {
  @Column({ type: DataType.INTEGER, primaryKey: true })
  id: number;

  @Column({ type: DataType.STRING(10), allowNull: false, defaultValue: 'auto' })
  mode: string;

  @Column({ type: DataType.STRING(30), allowNull: true })
  theme: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  effects: boolean;

  @Column({ type: DataType.STRING(80), allowNull: true })
  greeting_ru: string | null;

  @Column({ type: DataType.STRING(80), allowNull: true })
  greeting_uz: string | null;
}

/** Admin belgilagan sanalar (masalan Ramazon). Sanalar Toshkent kalendari bo'yicha, ikkalasi ham kiradi. */
@Table({ tableName: 'site_theme_events', timestamps: false })
export class SiteThemeEvent extends Model<
  SiteThemeEvent,
  Record<string, unknown>
> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @Column({ type: DataType.STRING(30), allowNull: false })
  theme: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  date_from: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  date_to: string;

  @Column({ type: DataType.STRING(80), allowNull: true })
  greeting_ru: string | null;

  @Column({ type: DataType.STRING(80), allowNull: true })
  greeting_uz: string | null;
}
