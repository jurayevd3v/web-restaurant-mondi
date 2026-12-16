import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Category } from '../category/models/category.model';
import { PAGE_SIZE, paginated } from '../common/pagination';
import { FilesService } from '../files/files.service';
import { MenuCreateDto } from './dto/menu-create.dto';
import { MenuUpdateDto } from './dto/menu-update.dto';
import { Menu } from './models/menu.model';

/** DTO dan faqat bazaga yoziladigan maydonlarni ajratib oladi. */
const FIELDS = [
  'name',
  'price',
  'discount',
  'type',
  'new',
  'is_available',
  'description',
  'sort',
  'category_id',
] as const;

function pickFields(dto: MenuUpdateDto): Partial<Menu> {
  const values: Record<string, unknown> = {};
  for (const field of FIELDS) {
    if (dto[field] !== undefined) values[field] = dto[field];
  }
  return values as Partial<Menu>;
}

@Injectable()
export class MenuService {
  constructor(
    @InjectModel(Menu) private readonly repo: typeof Menu,
    @InjectModel(Category) private readonly categories: typeof Category,
    private readonly fileService: FilesService,
  ) {}

  private async assertCategory(category_id?: number) {
    if (category_id === undefined) return;
    const exists = await this.categories.count({ where: { id: category_id } });
    if (!exists) throw new BadRequestException('Kategoriya topilmadi');
  }

  async create(dto: MenuCreateDto, image: Express.Multer.File) {
    await this.assertCategory(dto.category_id);
    const image_name = await this.fileService.createFile(image);
    try {
      const menu = await this.repo.create({
        ...pickFields(dto),
        image: image_name,
      });
      return { message: 'Menu created', menu };
    } catch (error) {
      await this.fileService.deleteFile(image_name);
      throw error;
    }
  }

  async getAll() {
    const menus = await this.repo.findAll({ include: { all: true } });
    // `type` belgilangan taomlar birinchi
    return menus.sort((a, b) => Number(!!b.type) - Number(!!a.type));
  }

  async paginate(category_id: number, page: number) {
    const { rows, count } = await this.repo.findAndCountAll({
      where: { category_id },
      order: [['id', 'ASC']],
      offset: (page - 1) * PAGE_SIZE,
      limit: PAGE_SIZE,
    });
    if (rows.length === 0) {
      throw new NotFoundException(
        'No menus found for the specified category ID',
      );
    }
    return paginated('Menus retrieved successfully', rows, page, count);
  }

  async getOne(id: number): Promise<Menu> {
    const menu = await this.repo.findByPk(id);
    if (!menu) throw new NotFoundException('Taom topilmadi');
    return menu;
  }

  async delOne(id: number) {
    const menu = await this.getOne(id);
    await menu.destroy();
    await this.fileService.deleteFile(menu.image);
    return { message: 'Menu deleted' };
  }

  async update(id: number, dto: MenuUpdateDto, image?: Express.Multer.File) {
    const existing = await this.getOne(id);
    await this.assertCategory(dto.category_id);

    const oldImage = existing.image;
    const newImage = image
      ? await this.fileService.createFile(image)
      : undefined;
    const changes = pickFields(dto);
    if (newImage) changes.image = newImage;

    let menu: [number];
    try {
      menu = await this.repo.update(changes, { where: { id } });
    } catch (error) {
      await this.fileService.deleteFile(newImage);
      throw error;
    }
    // Eski rasm faqat yangisi bazaga yozilgandan keyin o'chiriladi
    if (newImage) await this.fileService.deleteFile(oldImage);

    return { message: 'Menu updated', menu };
  }
}
