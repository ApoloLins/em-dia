/**
 * Erro de regra de negócio com status HTTP e código estável, consumido pelo web
 * para exibir a mensagem exata das telas do protótipo.
 */
export class ErroNegocio extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: string,
    mensagem: string,
    public readonly detalhes?: unknown,
  ) {
    super(mensagem);
    this.name = 'ErroNegocio';
  }
}

export const naoEncontrado = (o: string) => new ErroNegocio(404, 'NAO_ENCONTRADO', `${o} não encontrado(a).`);
export const proibido = (msg = 'Seu perfil não tem acesso a este recurso.') =>
  new ErroNegocio(403, 'PROIBIDO', msg);
export const conflito = (codigo: string, msg: string, detalhes?: unknown) =>
  new ErroNegocio(409, codigo, msg, detalhes);
export const invalido = (codigo: string, msg: string, detalhes?: unknown) =>
  new ErroNegocio(422, codigo, msg, detalhes);
