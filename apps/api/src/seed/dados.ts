/**
 * Dados de demonstração (fictícios). Iguais ao protótipo navegável (docs/prototipo.html).
 */

export const SENHA_DEMO = 'Demo@2026';

export const CONDOMINIO = {
  nome: 'Residencial Jardim das Mangueiras',
  cnpj: '12.345.678/0001-90',
  cidade: 'Jaboatão dos Guararapes',
  uf: 'PE',
  valorTaxa: '430.00',
  diaVencimento: 10,
  percentualMulta: '0.0200',
  jurosMensal: '0.0100',
  indiceCorrecao: 'INPC',
  entradaMinima: '0.2000',
  maxParcelas: 12,
  parcelaMinima: '150.00',
  prazoRespostaDiasUteis: 5,
  reguaLembreteDias: 5,
  reguaNotificacaoDias: 30,
  /** Implantação do sistema: a régua automática atua sobre taxas vencidas a partir daqui. */
  reguaInicio: new Date('2026-11-01T00:00:00.000Z'),
};

export const USUARIOS = [
  { email: 'sindica@emdia.dev', nome: 'Marta Albuquerque', perfil: 'SINDICO' as const, oab: null },
  { email: 'adm@emdia.dev', nome: 'Gestão Predial', perfil: 'ADMINISTRADORA' as const, oab: null },
  {
    email: 'advogado@emdia.dev',
    nome: 'Dr. André Câmara',
    perfil: 'ADVOGADO' as const,
    oab: 'OAB/PE 00000 (fictício)',
  },
];

/** 6 blocos (A a F) × 5 andares × 8 apartamentos = 240 unidades. */
export const BLOCOS = ['A', 'B', 'C', 'D', 'E', 'F'];
export const ANDARES = [1, 2, 3, 4, 5];
export const APTOS_POR_ANDAR = 8;

/**
 * Unidades citadas no protótipo. A B-110 e a A-309 ficam fora da grade de 8
 * apartamentos por andar; por isso substituem a B-108 e a A-308, mantendo o total
 * de 240 unidades.
 */
export const SUBSTITUICOES_UNIDADE: Record<string, string> = { 'B-108': 'B-110', 'A-308': 'A-309' };

/** Condôminos nomeados no protótipo (devedores de demonstração). */
export const CONDOMINOS_NOMEADOS: Record<
  string,
  { nome: string; cpf: string; email: string; telefone: string }
> = {
  'C-203': {
    nome: 'Rafael Nunes',
    cpf: '111.222.333-96',
    email: 'rafael.nunes@email.com',
    telefone: '+5581998761203',
  },
  'A-101': {
    nome: 'Diego Amorim',
    cpf: '222.333.444-05',
    email: 'diego.amorim@email.com',
    telefone: '+5581997650101',
  },
  'D-305': {
    nome: 'Sônia Barreto',
    cpf: '333.444.555-14',
    email: 'sonia.barreto@email.com',
    telefone: '+5581996540305',
  },
  'B-402': {
    nome: 'Tiago Moura',
    cpf: '444.555.666-23',
    email: 'tiago.moura@email.com',
    telefone: '+5581995430402',
  },
  'B-110': {
    nome: 'Carla Menezes',
    cpf: '555.666.777-32',
    email: 'carla.menezes@email.com',
    telefone: '+5581994320110',
  },
  'E-207': {
    nome: 'Paulo Siqueira',
    cpf: '666.777.888-41',
    email: 'paulo.siqueira@email.com',
    telefone: '+5581993210207',
  },
  'F-501': {
    nome: 'Helena Duarte',
    cpf: '777.888.999-50',
    email: 'helena.duarte@email.com',
    telefone: '+5581992100501',
  },
  'B-201': {
    nome: 'Fernanda Rocha',
    cpf: '888.999.000-69',
    email: 'fernanda.rocha@email.com',
    telefone: '+5581991090201',
  },
  'C-108': {
    nome: 'Lúcia Ferraz',
    cpf: '999.000.111-78',
    email: 'lucia.ferraz@email.com',
    telefone: '+5581990980108',
  },
  'A-309': {
    nome: 'Bruno Teixeira',
    cpf: '000.111.222-87',
    email: 'bruno.teixeira@email.com',
    telefone: '+5581989870309',
  },
};

/** Nomes fictícios para os demais condôminos. */
export const PRENOMES = [
  'Ana',
  'Bruna',
  'Caio',
  'Daniela',
  'Eduardo',
  'Fábio',
  'Gabriela',
  'Heitor',
  'Isabela',
  'João',
  'Karina',
  'Leonardo',
  'Mariana',
  'Nelson',
  'Olívia',
  'Pedro',
  'Queila',
  'Renato',
  'Sabrina',
  'Tomás',
  'Úrsula',
  'Vinícius',
  'Wanda',
  'Yuri',
  'Zélia',
];
export const SOBRENOMES = [
  'Albuquerque',
  'Barros',
  'Cavalcanti',
  'Dantas',
  'Esteves',
  'Farias',
  'Gusmão',
  'Holanda',
  'Lacerda',
  'Macedo',
  'Novaes',
  'Oliveira',
  'Pessoa',
  'Queiroz',
  'Ribeiro',
  'Sampaio',
  'Tavares',
  'Vasconcelos',
];

/**
 * INPC acumulado de demonstração, da competência até a data de cálculo (01/12/2026).
 * Os quatro últimos são os usados nos testes obrigatórios do motor.
 */
export const INPC_ACUMULADO_DEMO: Record<string, string> = {
  '2026-03': '0.031',
  '2026-04': '0.027',
  '2026-05': '0.024',
  '2026-06': '0.020',
  '2026-07': '0.016',
  '2026-08': '0.012',
  '2026-09': '0.0085',
  '2026-10': '0.005',
  '2026-11': '0.002',
};
