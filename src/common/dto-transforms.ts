import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

/** Forma (multipart) bo'sh maydonni "", "undefined" yoki "null" matni qilib yuboradi. */
const isBlank = (v: unknown) =>
  v === undefined ||
  v === null ||
  v === '' ||
  v === 'undefined' ||
  v === 'null';

export const BlankToUndefined = () =>
  Transform(({ value }) => (isBlank(value) ? undefined : value));

/** Matn sifatida kelgan butun sonni (masalan "5") songa aylantiradi. */
export const ToInt = () =>
  Transform(({ value }) => {
    if (isBlank(value)) return undefined;
    if (typeof value === 'number') return value;
    return /^-?\d{1,9}$/.test(String(value).trim())
      ? Number(String(value).trim())
      : value;
  });

/** "true" / "false" matnini boolean ga aylantiradi. */
export const ToBool = () =>
  Transform(({ value }) => {
    if (isBlank(value)) return undefined;
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  });

export const OptionalSort = () =>
  applyDecorators(ToInt(), IsOptional(), IsInt(), Min(0), Max(100000));

export const OptionalBool = () =>
  applyDecorators(ToBool(), IsOptional(), IsBoolean());
