import { Column, DataType, Model, Table } from 'sequelize-typescript';

export interface ThemeBackground {
  from: string;
  to: string;
}

export interface ThemeToy {
  kind: string;
  x: number;
  y: number;
  size: number;
  color: string | null;
}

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

  /** Admin tanlagan fon ranglari. null — mavzuning o'z ranglari. */
  @Column({ type: DataType.JSONB, allowNull: true })
  background: ThemeBackground | null;

  /** Birinchi ekrandagi o'yinchoqlar, chizilish tartibida. */
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] })
  toys: ThemeToy[];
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
