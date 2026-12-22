import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';

export const HALL_FLOORS = [
  'wood',
  'parquet',
  'tile',
  'checker',
  'stone',
  'concrete',
  'carpet',
  'grass',
];
export const HALL_WALLS = ['full', 'low', 'none'];
export const ITEM_KINDS = [
  'table',
  'chair',
  'armchair',
  'sofa',
  'wall',
  'fence',
  'door',
  'window',
  'column',
  'stairs',
  'reception',
  'bar',
  'showcase',
  'shelf',
  'appliance',
  'tv',
  'plant',
  'lamp',
  'carpet',
  'stage',
  'kids',
  'zone',
];
export const TABLE_SHAPES = ['round', 'rect'];

/** Kafe zali (xona). O'lchamlar santimetrda. */
@Table({ tableName: 'halls' })
export class Hall extends Model<Hall, Record<string, unknown>> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @Column({ type: DataType.STRING(60), allowNull: false })
  name: string;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  sort: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  width: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  length: number;

  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'wood' })
  floor: string;

  @Column({ type: DataType.STRING(10), allowNull: false, defaultValue: 'full' })
  walls: string;

  @Column({ type: DataType.STRING(20), allowNull: true })
  wall_color: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  is_public: boolean;

  @HasMany(() => HallItem, { onDelete: 'CASCADE' })
  items: HallItem[];
}

/** Zaldagi narsa: stol, devor, bar, o'simlik... `x`, `y` — markazi. */
@Table({
  tableName: 'hall_items',
  indexes: [{ fields: ['hall_id', 'position'] }],
})
export class HallItem extends Model<HallItem, Record<string, unknown>> {
  @Column({ type: DataType.INTEGER, autoIncrement: true, primaryKey: true })
  id: number;

  @ForeignKey(() => Hall)
  @Column({ type: DataType.INTEGER, allowNull: false })
  hall_id: number;
  @BelongsTo(() => Hall, { onDelete: 'CASCADE' })
  hall: Hall;

  /** Paneldagi tartib (javob so'rovdagi tartibda qaytadi). */
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  position: number;

  @Column({ type: DataType.STRING(20), allowNull: false })
  kind: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  x: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  y: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  width: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  depth: number;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  rotation: number;

  @Column({ type: DataType.STRING(30), allowNull: true })
  label: string | null;

  @Column({ type: DataType.INTEGER, allowNull: true })
  seats: number | null;

  @Column({ type: DataType.STRING(10), allowNull: true })
  shape: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  is_bookable: boolean;

  @Column({ type: DataType.STRING(20), allowNull: true })
  style: string | null;

  @Column({ type: DataType.STRING(20), allowNull: true })
  color: string | null;
}
