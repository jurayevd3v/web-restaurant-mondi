import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, WhereOptions } from 'sequelize';
import { DateRange } from '../common/date-range';
import { PAGE_SIZE, paginated } from '../common/pagination';
import { Employee } from '../employee/models/employee.model';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { Comment } from './models/comment.model';

@Injectable()
export class CommentsService {
  constructor(
    @InjectModel(Comment) private readonly repo: typeof Comment,
    @InjectModel(Employee) private readonly employees: typeof Employee,
  ) {}

  /** Izoh turi va xodim mosligini tekshiradi; restoran izohida xodim bo'lmaydi. */
  private async resolveTargetId(
    target_type: string,
    target_id?: number | null,
  ): Promise<number | null> {
    if (target_type !== 'employee') return null;
    if (!target_id) throw new BadRequestException('target_id majburiy');
    const exists = await this.employees.count({ where: { id: target_id } });
    if (!exists) throw new NotFoundException('Xodim topilmadi');
    return target_id;
  }

  async create(dto: CreateCommentDto) {
    const comment = await this.repo.create({
      target_type: dto.target_type,
      target_id: await this.resolveTargetId(dto.target_type, dto.target_id),
      full_name: dto.full_name?.trim() || undefined,
      comment: dto.comment,
      rating: dto.rating,
    });
    return { message: 'Comment created', comment };
  }

  async getAll() {
    return this.repo.findAll({ order: [['id', 'ASC']] });
  }

  /** Restoran izohlari; davr berilsa — faqat shu davrdagilari. */
  async getComment(range?: DateRange) {
    return this.stats({ target_type: 'restaurant' }, range);
  }

  /** Bitta xodim izohlari; davr berilsa — faqat shu davrdagilari. */
  async getEmployeeComment(id: number, range?: DateRange) {
    return this.stats({ target_type: 'employee', target_id: id }, range);
  }

  async paginate(page: number) {
    const { rows, count } = await this.repo.findAndCountAll({
      include: { all: true },
      order: [['id', 'ASC']],
      offset: (page - 1) * PAGE_SIZE,
      limit: PAGE_SIZE,
    });
    return paginated('Comment retrieved successfully', rows, page, count);
  }

  async getOne(id: number): Promise<Comment> {
    const comment = await this.repo.findByPk(id, { include: { all: true } });
    if (!comment) throw new NotFoundException('Izoh topilmadi');
    return comment;
  }

  async delOne(id: number) {
    const deleted = await this.repo.destroy({ where: { id } });
    if (!deleted) throw new NotFoundException('Izoh topilmadi');
    return { message: 'Comment deleted' };
  }

  async update(id: number, dto: UpdateCommentDto) {
    const existing = await this.repo.findByPk(id);
    if (!existing) throw new NotFoundException('Izoh topilmadi');

    const changes: Partial<Comment> = {};
    if (dto.full_name !== undefined) changes.full_name = dto.full_name;
    if (dto.comment !== undefined) changes.comment = dto.comment;
    if (dto.rating !== undefined) changes.rating = dto.rating;
    if (dto.target_type !== undefined || dto.target_id !== undefined) {
      const target_type = dto.target_type ?? existing.target_type;
      changes.target_type = target_type;
      changes.target_id = await this.resolveTargetId(
        target_type,
        dto.target_id ?? existing.target_id,
      );
    }

    const comment = await this.repo.update(changes, { where: { id } });
    return { message: 'Comment updated', comment };
  }

  private async stats(where: WhereOptions, range?: DateRange) {
    const comments = await this.repo.findAll({
      where: range
        ? { ...where, createdAt: { [Op.gte]: range.start, [Op.lt]: range.end } }
        : where,
      order: [['id', 'ASC']],
    });

    const totalComments = comments.length;
    const totalRating = comments.reduce((sum, c) => sum + c.rating, 0);
    const avgRating =
      totalComments > 0 ? (totalRating / totalComments).toFixed(2) : 0;

    return { totalComments, totalRating, avgRating, comments };
  }
}
