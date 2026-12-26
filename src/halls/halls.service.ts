import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { fn, col, Op, Transaction, where as sqlWhere } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { formatTashkent } from '../common/work-hours';
import { RealtimeService } from '../realtime/realtime.service';
import {
  Reservation,
  ReservationStatus,
} from '../reservations/reservation.model';
import { CreateHallDto, HallItemDto, SaveHallDto } from './hall.dto';
import { Hall, HallItem } from './hall.model';

const MAX_HALLS = 20;
const BARE = '_bare';
const PUBLIC_CACHE_MS = 30_000;
/** Zallar sonini tekshirish uchun tranzaksiya qulfi (ixtiyoriy doimiy son). */
const HALLS_LOCK = 4_812_001;

const BOOKED: string[] = [
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
];
/** Stolni band qilib turadigan holatlar. */
export const ACTIVE_BOOKING: string[] = [...BOOKED, ReservationStatus.SEATED];
/** Operator bo'shatishni unutsa, stol abadiy band qolmasin. */
const SEATED_MAX_MS = 12 * 60 * 60_000;

const ITEM_FIELDS = [
  'id',
  'hall_id',
  'kind',
  'x',
  'y',
  'width',
  'depth',
  'rotation',
  'label',
  'seats',
  'shape',
  'is_bookable',
  'style',
  'color',
] as const;

@Injectable()
export class HallsService {
  private publicCache: { at: number; data: unknown } | null = null;

  constructor(
    @InjectModel(Hall) private readonly halls: typeof Hall,
    @InjectModel(HallItem) private readonly items: typeof HallItem,
    @InjectModel(Reservation) private readonly reservations: typeof Reservation,
    private readonly sequelize: Sequelize,
    private readonly realtime: RealtimeService,
    private readonly config: ConfigService,
  ) {}

  /** Stol shu vaqt atrofida (± TABLE_HOLD_MIN daqiqa) band hisoblanadi. */
  holdMs(): number {
    const v = Number(this.config.get('TABLE_HOLD_MIN'));
    return (Number.isInteger(v) && v > 0 && v <= 24 * 60 ? v : 120) * 60_000;
  }

  // ======================= Ko'rinish =======================

  private view(hall: Hall) {
    return {
      id: hall.id,
      name: hall.name,
      sort: hall.sort,
      width: hall.width,
      length: hall.length,
      floor: hall.floor,
      walls: hall.walls,
      wall_color: hall.wall_color,
      is_public: hall.is_public,
      items: (hall.items ?? []).map((i) => this.itemView(i)),
    };
  }

  private itemView(i: HallItem) {
    const out: Record<string, unknown> = {};
    for (const k of ITEM_FIELDS) out[k] = i[k];
    return out;
  }

  private async load(
    where: Record<string, unknown>,
    transaction?: Transaction,
  ) {
    return this.halls.findAll({
      where,
      include: [{ model: HallItem }],
      order: [
        ['sort', 'ASC'],
        ['id', 'ASC'],
        [{ model: HallItem, as: 'items' }, 'position', 'ASC'],
        [{ model: HallItem, as: 'items' }, 'id', 'ASC'],
      ],
      transaction,
    });
  }

  async publicHalls() {
    const now = Date.now();
    if (this.publicCache && now - this.publicCache.at < PUBLIC_CACHE_MS)
      return this.publicCache.data;
    const data = (await this.load({ is_public: true })).map((h) =>
      this.view(h),
    );
    this.publicCache = { at: now, data };
    return data;
  }

  async staffHalls() {
    return (await this.load({})).map((h) => this.view(h));
  }

  private changed(hallId: number) {
    this.publicCache = null;
    this.realtime.hall(hallId);
  }

  // ======================= Bandlik =======================

  /**
   * Shu vaqtga to'qnashadigan bronlar. Bron ± TABLE_HOLD_MIN band qiladi. O'tirgan
   * mehmon esa qachon ketishi noma'lum: stol hozirdan boshlab yana shuncha vaqt band.
   */
  private conflictWhere(at: Date) {
    const hold = this.holdMs();
    const now = Date.now();
    const from = at.getTime() - hold;
    return {
      [Op.or]: [
        {
          status: BOOKED,
          reserved_at: {
            [Op.gt]: new Date(from),
            [Op.lt]: new Date(at.getTime() + hold),
          },
        },
        {
          status: ReservationStatus.SEATED,
          reserved_at: {
            [Op.gt]: new Date(from < now ? now - SEATED_MAX_MS : from),
          },
        },
      ],
    };
  }

  /** Shu vaqtga band stollar. `exceptId` — hisobga olinmaydigan bron (o'tkazish uchun). */
  async busyTableIds(
    at: Date,
    exceptId?: number,
    transaction?: Transaction,
    tableId?: number,
  ): Promise<number[]> {
    const rows = await this.reservations.findAll({
      attributes: ['table_id'],
      where: {
        ...this.conflictWhere(at),
        table_id: tableId ?? { [Op.ne]: null },
        ...(exceptId ? { id: { [Op.ne]: exceptId } } : {}),
      },
      transaction,
    });
    return [...new Set(rows.map((r) => r.table_id as number))].sort(
      (a, b) => a - b,
    );
  }

  /**
   * Stolni bron uchun qulflab oladi (tranzaksiya ichida): ikki mehmon bir
   * vaqtda bir stolni ololmaydi. Topilmasa yoki stol bo'lmasa — 400.
   */
  async lockTable(tableId: number, transaction: Transaction) {
    const table = await this.items.findOne({
      where: { id: tableId, kind: 'table' },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!table) throw new BadRequestException('Stol topilmadi');
    const hall = await this.halls.findByPk(table.hall_id, { transaction });
    return { table, hall };
  }

  async assertFree(
    tableId: number,
    at: Date,
    transaction: Transaction,
    exceptId?: number,
  ) {
    const busy = await this.busyTableIds(at, exceptId, transaction, tableId);
    if (busy.length) throw new ConflictException('Bu stol shu vaqtga band');
  }

  /**
   * Operator uchun: sababini aytadi. `force` — yaqin bron bo'lsa ham o'tqazish
   * (mehmon bron vaqtigacha ketadi). O'tirgan mehmon ustiga hech qachon bo'lmaydi.
   */
  async assertFreeForStaff(
    tableId: number,
    at: Date,
    transaction: Transaction,
    opts: { exceptId?: number; force?: boolean } = {},
  ) {
    const rows = await this.reservations.findAll({
      where: {
        ...this.conflictWhere(at),
        table_id: tableId,
        ...(opts.exceptId ? { id: { [Op.ne]: opts.exceptId } } : {}),
      },
      order: [['reserved_at', 'ASC']],
      transaction,
    });
    if (rows.some((r) => r.status === ReservationStatus.SEATED))
      throw new ConflictException({
        message: "Bu stolda hozir mehmon o'tiribdi. Avval stolni bo'shating.",
        error: 'TableSeated',
      });
    if (rows.length && !opts.force)
      throw new ConflictException({
        message: `Bu stol ${formatTashkent(rows[0].reserved_at)} ga band qilingan (bron №${rows[0].id})`,
        error: 'TableBooked',
      });
  }

  // ======================= Tahrirlash =======================

  private async assertNameFree(
    name: string,
    exceptId: number | null,
    t: Transaction,
  ) {
    const same = await this.halls.findOne({
      where: {
        [Op.and]: [
          sqlWhere(fn('lower', col('name')), name.toLowerCase()),
          ...(exceptId ? [{ id: { [Op.ne]: exceptId } }] : []),
        ],
      },
      transaction: t,
    });
    if (same) throw new ConflictException('Bunday nomli zal bor');
  }

  /** Narsalarni zal o'lchamiga va bir-biriga nisbatan tekshiradi. */
  private checkItems(
    items: HallItemDto[],
    width: number,
    length: number,
  ): void {
    const errors: string[] = [];
    const labels = new Set<string>();
    items.forEach((it, i) => {
      const n = `items[${i}]`;
      if (it.x > width) errors.push(`${n}: x zal kengligidan (${width}) katta`);
      if (it.y > length)
        errors.push(`${n}: y zal uzunligidan (${length}) katta`);
      if (it.kind === 'table') {
        const key = (it.label ?? '').toLowerCase();
        if (labels.has(key))
          errors.push(`${n}: «${it.label}» raqamli stol zalda allaqachon bor`);
        labels.add(key);
      }
    });
    if (errors.length) throw new BadRequestException(errors);
  }

  /**
   * Muharrirda nusxa olingan narsa asl id bilan kelishi mumkin: birinchisi asl
   * narsa bo'lib qoladi (bronlari bilan), keyingilari yangi yaratiladi.
   */
  private splitCopies(items: HallItemDto[]): HallItemDto[] {
    const ids = new Set<number>();
    return items.map((it) => {
      if (!it.id) return it;
      if (ids.has(it.id)) return { ...it, id: undefined };
      ids.add(it.id);
      return it;
    });
  }

  /** Stulsiz stol belgisi alohida ustunda emas, style oxirida saqlanadi: «wood_bare». */
  private itemStyle(it: HallItemDto): string | null {
    if (it.kind !== 'table' || !it.bare || it.style?.endsWith(BARE))
      return it.style ?? null;
    return `${it.style ?? 'wood'}${BARE}`;
  }

  private itemValues(it: HallItemDto, hallId: number, position: number) {
    const table = it.kind === 'table';
    return {
      hall_id: hallId,
      position,
      kind: it.kind,
      x: it.x,
      y: it.y,
      width: it.width,
      depth: it.depth,
      rotation: it.rotation ?? 0,
      label: table || it.kind === 'zone' ? it.label ?? null : null,
      seats: table ? it.seats : null,
      shape: table ? it.shape : null,
      is_bookable: table ? it.is_bookable ?? true : false,
      style: this.itemStyle(it),
      color: it.color ?? null,
    };
  }

  /** Zal narsalarini so'rovdagi ro'yxatga moslaydi; javob tartibi so'rov tartibida. */
  private async syncItems(hall: Hall, items: HallItemDto[], t: Transaction) {
    const existing = await this.items.findAll({
      where: { hall_id: hall.id },
      transaction: t,
    });
    const byId = new Map(existing.map((i) => [i.id, i]));
    const foreign = items.filter((i) => i.id !== undefined && !byId.has(i.id));
    if (foreign.length) {
      throw new BadRequestException(
        foreign.map((i) => `id=${i.id} bu zalga tegishli emas`),
      );
    }
    const keep = new Set(items.filter((i) => i.id).map((i) => i.id));
    const removed = existing.filter((i) => !keep.has(i.id)).map((i) => i.id);
    // Stol bo'lmay qolgan narsadagi bronlar ham stolsiz qoladi (label matni saqlanadi)
    const noLongerTable = items
      .filter(
        (i) => i.id && byId.get(i.id).kind === 'table' && i.kind !== 'table',
      )
      .map((i) => i.id);
    const detach = [...removed, ...noLongerTable];
    if (detach.length) {
      await this.reservations.update(
        { table_id: null },
        { where: { table_id: detach }, transaction: t },
      );
    }
    if (removed.length)
      await this.items.destroy({ where: { id: removed }, transaction: t });
    const out: HallItem[] = [];
    for (const [pos, it] of items.entries()) {
      const values = this.itemValues(it, hall.id, pos);
      if (it.id) {
        const row = byId.get(it.id);
        await row.update(values, { transaction: t });
        out.push(row);
      } else {
        out.push(await this.items.create(values, { transaction: t }));
      }
    }
    return out;
  }

  async create(dto: CreateHallDto) {
    const items = dto.items ?? [];
    if (items.some((i) => i.id !== undefined))
      throw new BadRequestException('Yangi zal narsalarida id bo‘lmaydi');
    this.checkItems(items, dto.width, dto.length);
    const result = await this.sequelize.transaction(async (t) => {
      await this.sequelize.query('SELECT pg_advisory_xact_lock(:k)', {
        replacements: { k: HALLS_LOCK },
        transaction: t,
      });
      if ((await this.halls.count({ transaction: t })) >= MAX_HALLS)
        throw new BadRequestException(
          `Zallar soni ${MAX_HALLS} tadan oshmaydi`,
        );
      await this.assertNameFree(dto.name, null, t);
      const last = (await this.halls.max('sort', { transaction: t })) as
        | number
        | null;
      const hall = await this.halls.create(
        {
          name: dto.name,
          sort: dto.sort ?? Math.min(1000, (last ?? 0) + 1),
          width: dto.width,
          length: dto.length,
          floor: dto.floor ?? 'wood',
          walls: dto.walls ?? 'full',
          wall_color: dto.wall_color ?? null,
          is_public: dto.is_public ?? true,
        },
        { transaction: t },
      );
      hall.items = await this.syncItems(hall, items, t);
      return hall;
    });
    this.changed(result.id);
    return this.view(result);
  }

  async save(id: number, dto: SaveHallDto) {
    const items = this.splitCopies(dto.items);
    this.checkItems(items, dto.width, dto.length);
    const result = await this.sequelize.transaction(async (t) => {
      const hall = await this.halls.findByPk(id, {
        lock: t.LOCK.UPDATE,
        transaction: t,
      });
      if (!hall) throw new NotFoundException('Zal topilmadi');
      await this.assertNameFree(dto.name, id, t);
      await hall.update(
        {
          name: dto.name,
          width: dto.width,
          length: dto.length,
          ...(dto.sort !== undefined ? { sort: dto.sort } : {}),
          ...(dto.floor !== undefined ? { floor: dto.floor } : {}),
          ...(dto.walls !== undefined ? { walls: dto.walls } : {}),
          ...(dto.wall_color !== undefined
            ? { wall_color: dto.wall_color }
            : {}),
          ...(dto.is_public !== undefined ? { is_public: dto.is_public } : {}),
        },
        { transaction: t },
      );
      hall.items = await this.syncItems(hall, items, t);
      return hall;
    });
    this.changed(id);
    return this.view(result);
  }

  async remove(id: number) {
    await this.sequelize.transaction(async (t) => {
      const hall = await this.halls.findByPk(id, {
        lock: t.LOCK.UPDATE,
        transaction: t,
      });
      if (!hall) throw new NotFoundException('Zal topilmadi');
      const tables = await this.items.findAll({
        attributes: ['id'],
        where: { hall_id: id },
        transaction: t,
      });
      if (tables.length) {
        await this.reservations.update(
          { table_id: null },
          { where: { table_id: tables.map((x) => x.id) }, transaction: t },
        );
      }
      await this.items.destroy({ where: { hall_id: id }, transaction: t });
      await hall.destroy({ transaction: t });
    });
    this.changed(id);
    return { message: 'ok' };
  }
}
