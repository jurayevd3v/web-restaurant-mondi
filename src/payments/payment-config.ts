import { ConfigService } from '@nestjs/config';

/**
 * To'lov provayderlari sozlamalari. Kalitlar .env ga yozilishi bilan provayder
 * yoqiladi — kodga tegish shart emas.
 */
export interface PaymeConfig {
  merchantId: string;
  key: string;
  checkoutUrl: string;
}
export interface ClickConfig {
  serviceId: string;
  merchantId: string;
  secretKey: string;
}

export function paymeConfig(config: ConfigService): PaymeConfig | null {
  const merchantId = (config.get<string>('PAYME_MERCHANT_ID') ?? '').trim();
  const key = (config.get<string>('PAYME_KEY') ?? '').trim();
  if (!merchantId || !key) return null;
  return {
    merchantId,
    key,
    checkoutUrl: (
      config.get<string>('PAYME_CHECKOUT_URL') || 'https://checkout.paycom.uz'
    ).replace(/\/$/, ''),
  };
}

export function clickConfig(config: ConfigService): ClickConfig | null {
  const serviceId = (config.get<string>('CLICK_SERVICE_ID') ?? '').trim();
  const merchantId = (config.get<string>('CLICK_MERCHANT_ID') ?? '').trim();
  const secretKey = (config.get<string>('CLICK_SECRET_KEY') ?? '').trim();
  if (!serviceId || !merchantId || !secretKey) return null;
  return { serviceId, merchantId, secretKey };
}

export function isProviderEnabled(
  config: ConfigService,
  method: string,
): boolean {
  if (method === 'payme') return !!paymeConfig(config);
  if (method === 'click') return !!clickConfig(config);
  return false;
}

/** To'lovdan keyin mijoz qaytadigan sahifa (saytdagi buyurtma sahifasi). */
function returnUrl(config: ConfigService, trackToken: string): string | null {
  const base = (config.get<string>('SITE_URL') ?? '').trim().replace(/\/$/, '');
  return base ? `${base}/order/${trackToken}` : null;
}

/**
 * Mijozni to'lov sahifasiga yo'naltiradigan havola. Summa buyurtmaning joriy
 * jami summasi; provayder callback'ida bazadagi summa bilan qayta tekshiriladi.
 */
export function buildPayUrl(
  config: ConfigService,
  order: {
    id: number;
    total: number;
    payment_method: string;
    track_token: string;
  },
): string | null {
  const back = returnUrl(config, order.track_token);
  if (order.payment_method === 'payme') {
    const c = paymeConfig(config);
    if (!c) return null;
    const params = [
      `m=${c.merchantId}`,
      `ac.order_id=${order.id}`,
      `a=${order.total * 100}`,
      'l=uz',
    ];
    if (back) params.push(`c=${back}`);
    return `${c.checkoutUrl}/${Buffer.from(params.join(';')).toString('base64')}`;
  }
  if (order.payment_method === 'click') {
    const c = clickConfig(config);
    if (!c) return null;
    const q = new URLSearchParams({
      service_id: c.serviceId,
      merchant_id: c.merchantId,
      amount: order.total.toFixed(2),
      transaction_param: String(order.id),
    });
    if (back) q.set('return_url', back);
    return `https://my.click.uz/services/pay?${q.toString()}`;
  }
  return null;
}
