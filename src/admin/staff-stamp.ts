import { AuthUser } from '../decorators/current-user.decorator';
import { Admin } from './models/admin.model';

/** Amalni bajargan xodim: akkaunt keyin o'zgarsa ham o'sha paytdagi ism va rol qoladi. */
export interface StaffStamp {
  id: number;
  name: string;
  role: string;
}

export async function staffStamp(
  admins: typeof Admin,
  user: AuthUser,
): Promise<StaffStamp> {
  const admin = await admins.findByPk(user.id, { attributes: ['id', 'name'] });
  return { id: user.id, name: admin?.name ?? '', role: user.role };
}
