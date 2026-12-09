import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { col, fn, Op, WhereOptions } from 'sequelize';
import { DateRange } from '../common/date-range';
import { PAGE_SIZE, paginated } from '../common/pagination';
import { Comment } from '../comments/models/comment.model';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { Employee } from './models/employee.model';

/** Mehmonlarga ko'rinadigan maydonlar — telefon va tug'ilgan kun faqat admin uchun. */
const PUBLIC_ATTRIBUTES = ['id', 'full_name', 'role'];

interface RatingRow {
  target_id: number;
  total: string;
  average: string | null;
}

@Injectable()
export class EmployeeService {
  constructor(
    @InjectModel(Employee) private readonly repo: typeof Employee,
    @InjectModel(Comment) private readonly comments: typeof Comment,
  ) {}

  async create(dto: CreateEmployeeDto) {
    const employee = await this.repo.create({
      full_name: dto.full_name,
      birthday: dto.birthday,
      phone_number: dto.phone_number,
      role: dto.role,
    });
    return { message: 'Employee created', employee };
  }

  /**
   * Xodimlar o'rtacha bahosi bilan. Izohlar ro'yxati yuklanmaydi —
   * baho bazaning o'zida (AVG/COUNT) hisoblanadi.
   */
  async getAll(isAdmin: boolean) {
    const [employees, ratings] = await Promise.all([
      this.repo.findAll({
        attributes: isAdmin ? undefined : PUBLIC_ATTRIBUTES,
        order: [['id', 'ASC']],
      }),
      this.ratings(),
    ]);
    return employees.map((emp) => this.withRating(emp, ratings.get(emp.id)));
  }

  /** Berilgan davrda izoh olgan xodimlar va shu davrdagi o'rtacha bahosi. */
  async getStats({ start, end }: DateRange) {
    const ratings = await this.ratings({
      createdAt: { [Op.gte]: start, [Op.lt]: end },
    });
    if (ratings.size === 0) return [];
    const employees = await this.repo.findAll({
      where: { id: [...ratings.keys()] },
      order: [['id', 'ASC']],
    });
    return employees.map((emp) => this.withRating(emp, ratings.get(emp.id)));
  }

  async paginate(page: number, isAdmin: boolean) {
    const { rows, count } = await this.repo.findAndCountAll({
      attributes: isAdmin ? undefined : PUBLIC_ATTRIBUTES,
      order: [['id', 'ASC']],
      offset: (page - 1) * PAGE_SIZE,
      limit: PAGE_SIZE,
    });
    return paginated('Employee retrieved successfully', rows, page, count);
  }

  async getOne(id: number, isAdmin: boolean): Promise<Employee> {
    const employee = await this.repo.findByPk(id, {
      attributes: isAdmin ? undefined : PUBLIC_ATTRIBUTES,
    });
    if (!employee) throw new NotFoundException('Xodim topilmadi');
    return employee;
  }

  async delOne(id: number) {
    const deleted = await this.repo.destroy({ where: { id } });
    if (!deleted) throw new NotFoundException('Xodim topilmadi');
    return { message: 'Employee deleted' };
  }

  async update(id: number, dto: UpdateEmployeeDto) {
    const changes: Partial<Employee> = {};
    if (dto.full_name !== undefined) changes.full_name = dto.full_name;
    if (dto.birthday !== undefined) changes.birthday = dto.birthday;
    if (dto.phone_number !== undefined) changes.phone_number = dto.phone_number;
    if (dto.role !== undefined) changes.role = dto.role;

    const employee = await this.repo.update(changes, { where: { id } });
    if (!employee[0]) throw new NotFoundException('Xodim topilmadi');
    return { message: 'Employee updated', employee };
  }

  /** Xodim id → { izohlar soni, o'rtacha baho }. */
  private async ratings(where: WhereOptions = {}) {
    const rows = (await this.comments.findAll({
      attributes: [
        'target_id',
        [fn('COUNT', col('id')), 'total'],
        [fn('AVG', col('rating')), 'average'],
      ],
      where: { ...where, target_id: { [Op.ne]: null } },
      group: ['target_id'],
      raw: true,
    })) as unknown as RatingRow[];
    return new Map(rows.map((row) => [Number(row.target_id), row]));
  }

  private withRating(emp: Employee, rating?: RatingRow) {
    const totalComments = rating ? Number(rating.total) : 0;
    return {
      ...emp.toJSON(),
      totalComments,
      avgRating: totalComments > 0 ? Number(rating.average).toFixed(2) : 0,
    };
  }
}
