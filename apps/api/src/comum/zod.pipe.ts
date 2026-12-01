import { PipeTransform } from '@nestjs/common';
import { ZodSchema } from 'zod';

/** Valida o corpo/consulta com o MESMO schema Zod usado nos formulários do web. */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(valor: unknown): T {
    return this.schema.parse(valor);
  }
}
