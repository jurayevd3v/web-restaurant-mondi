import { Column, DataType, HasMany, Model, Table } from 'sequelize-typescript';
import { Menu } from '../../menu/models/menu.model';

interface CategoryAttr {
  name: string;
  image: string;
  sort: number;
  is_archived: boolean;
}

@Table({ tableName: 'category' })
export class Category extends Model<Category, CategoryAttr> {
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
  image: string;

  @Column({
    type: DataType.INTEGER,
  })
  sort: number;

  /** true — arxivda: sayt va ilovaga berilmaydi, buyurtma qilib bo'lmaydi. */
  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  })
  is_archived: boolean;

  @HasMany(() => Menu, { onDelete: 'CASCADE' })
  menu: Menu[];
}
