import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PAGE_SIZE, paginated, sortWithZeroAtEnd } from '../common/pagination';
import { FilesService } from '../files/files.service';
import { Menu } from '../menu/models/menu.model';
import { CategoryCreateDto } from './dto/category-create.dto';
import { CategoryUpdateDto } from './dto/category-update.dto';
import { Category } from './models/category.model';

@Injectable()
export class CategoryService {
  constructor(
    @InjectModel(Category) private readonly repo: typeof Category,
    @InjectModel(Menu) private readonly repoMenu: typeof Menu,
    private readonly fileService: FilesService,
  ) {}

  async create(dto: CategoryCreateDto, image: Express.Multer.File) {
    const image_name = await this.fileService.createFile(image);
    try {
      const category = await this.repo.create({
        name: dto.name,
        sort: dto.sort,
        image: image_name,
      });
      return { message: 'Category created', category };
    } catch (error) {
      await this.fileService.deleteFile(image_name);
      throw error;
    }
  }

  async getAll() {
    const categories = await this.repo.findAll({
      where: { is_archived: false },
    });
    return categories.sort(sortWithZeroAtEnd);
  }

  async paginate(category_id: number, page: number) {
    const [category, menus] = await Promise.all([
      this.repo.findOne({ where: { id: category_id, is_archived: false } }),
      this.repoMenu.findAndCountAll({
        where: { category_id, is_archived: false },
        order: [['id', 'ASC']],
        offset: (page - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      }),
    ]);
    if (!category) throw new NotFoundException('Kategoriya topilmadi');
    return paginated(
      'Menus retrieved successfully',
      menus.rows,
      page,
      menus.count,
      {
        category,
      },
    );
  }

  async getOne(id: number): Promise<Category> {
    const category = await this.repo.findOne({
      where: { id, is_archived: false },
      include: [
        { model: Menu, where: { is_archived: false }, required: false },
      ],
    });
    if (!category) throw new NotFoundException('Kategoriya topilmadi');
    category.menu?.sort(sortWithZeroAtEnd);
    return category;
  }

  async delOne(id: number) {
    const category = await this.repo.findByPk(id);
    if (!category) throw new NotFoundException('Kategoriya topilmadi');

    // Kategoriya bilan birga uning taomlari ham o'chadi (CASCADE) — rasmlarini ham tozalaymiz
    const menus = await this.repoMenu.findAll({
      where: { category_id: id },
      attributes: ['image'],
    });
    await category.destroy();
    await Promise.all(
      [category.image, ...menus.map((m) => m.image)].map((name) =>
        this.fileService.deleteFile(name),
      ),
    );
    return { message: 'Category deleted' };
  }

  async update(
    id: number,
    dto: CategoryUpdateDto,
    image?: Express.Multer.File,
  ) {
    const existing = await this.repo.findByPk(id);
    if (!existing) throw new NotFoundException('Kategoriya topilmadi');

    const oldImage = existing.image;
    const newImage = image
      ? await this.fileService.createFile(image)
      : undefined;

    const changes: Partial<Category> = {};
    if (dto.name !== undefined) changes.name = dto.name;
    if (dto.sort !== undefined) changes.sort = dto.sort;
    if (dto.is_archived !== undefined) changes.is_archived = dto.is_archived;
    if (newImage) changes.image = newImage;

    let category: [number];
    try {
      category = await this.repo.update(changes, { where: { id } });
    } catch (error) {
      await this.fileService.deleteFile(newImage);
      throw error;
    }
    // Eski rasm faqat yangisi bazaga yozilgandan keyin o'chiriladi
    if (newImage) await this.fileService.deleteFile(oldImage);

    return { message: 'Category updated', category };
  }
}
