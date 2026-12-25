import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { Category } from '../../category/models/category.model';
import { finalPrice } from '../menu-price';

interface MenuAttr {
  category_id: number;
  name: string;
  price: string;
  discount: string;
  type: boolean;
  new: boolean;
  description: string;
  image: string;
  sort: number;
  is_available: boolean;
  is_archived: boolean;
}

@Table({ tableName: 'menu' })
export class Menu extends Model<Menu, MenuAttr> {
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
  price: string;

  @Column({
    type: DataType.STRING,
  })
  discount: string;

  /** Bazada saqlanmaydi: chegirma ayrilgan narx. */
  @Column({
    type: DataType.VIRTUAL(DataType.INTEGER, ['price', 'discount']),
    get(this: Menu) {
      return finalPrice(
        this.getDataValue('price'),
        this.getDataValue('discount'),
      );
    },
  })
  final_price: number | null;

  @Column({
    type: DataType.BOOLEAN,
  })
  type: boolean;

  @Column({
    type: DataType.BOOLEAN,
  })
  new: boolean;

  @Column({
    type: DataType.TEXT,
  })
  description: string;

  @Column({
    type: DataType.STRING,
  })
  image: string;

  @Column({
    type: DataType.INTEGER,
  })
  sort: number;

  /** false — taom vaqtincha yo'q (stop-list): menyuda ko'rinadi, lekin buyurtma qilib bo'lmaydi. */
  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  })
  is_available: boolean;

  /** true — arxivda: sayt va ilovaga berilmaydi, buyurtma qilib bo'lmaydi. */
  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  })
  is_archived: boolean;

  @ForeignKey(() => Category)
  @Column({
    type: DataType.INTEGER,
  })
  category_id: number;
  @BelongsTo(() => Category, { onDelete: 'CASCADE' })
  category: Category;
}
