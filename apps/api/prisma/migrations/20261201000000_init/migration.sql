-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Perfil" AS ENUM ('SINDICO', 'ADMINISTRADORA', 'ADVOGADO');

-- CreateEnum
CREATE TYPE "SituacaoCobranca" AS ENUM ('EM_ABERTO', 'NOTIFICADA', 'EM_NEGOCIACAO', 'ACORDO_ATIVO', 'ACORDO_DESCUMPRIDO', 'JUDICIALIZADA', 'QUITADA', 'ENCERRADA');

-- CreateEnum
CREATE TYPE "SituacaoProposta" AS ENUM ('PENDENTE', 'APROVADA', 'RECUSADA');

-- CreateEnum
CREATE TYPE "SituacaoParcela" AS ENUM ('A_VENCER', 'PAGA', 'VENCIDA');

-- CreateEnum
CREATE TYPE "TipoNotificacao" AS ENUM ('LEMBRETE', 'FORMAL');

-- CreateEnum
CREATE TYPE "CanalMensagem" AS ENUM ('EMAIL', 'WHATSAPP', 'OUTBOX');

-- CreateEnum
CREATE TYPE "FormaPagamento" AS ENUM ('BOLETO', 'PIX', 'DEPOSITO');

-- CreateEnum
CREATE TYPE "TipoAndamento" AS ENUM ('RECEBIMENTO', 'AJUIZAMENTO', 'CITACAO', 'ACORDO_JUDICIAL', 'QUITACAO', 'EXTINCAO', 'OUTRO');

-- CreateEnum
CREATE TYPE "TipoArquivo" AS ENUM ('CONVENCAO', 'ATA', 'DOSSIE', 'PLANILHA');

-- CreateTable
CREATE TABLE "Condominio" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cnpj" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "uf" CHAR(2) NOT NULL,
    "valorTaxa" DECIMAL(12,2) NOT NULL,
    "diaVencimento" INTEGER NOT NULL,
    "percentualMulta" DECIMAL(6,4) NOT NULL,
    "jurosMensal" DECIMAL(6,4) NOT NULL,
    "indiceCorrecao" TEXT NOT NULL DEFAULT 'INPC',
    "entradaMinima" DECIMAL(6,4) NOT NULL,
    "maxParcelas" INTEGER NOT NULL,
    "parcelaMinima" DECIMAL(12,2) NOT NULL,
    "prazoRespostaDiasUteis" INTEGER NOT NULL DEFAULT 5,
    "reguaLembreteDias" INTEGER NOT NULL DEFAULT 5,
    "reguaNotificacaoDias" INTEGER NOT NULL DEFAULT 30,
    "reguaAtiva" BOOLEAN NOT NULL DEFAULT true,
    "convencaoArquivoId" TEXT,
    "ataArquivoId" TEXT,

    CONSTRAINT "Condominio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Unidade" (
    "id" TEXT NOT NULL,
    "condominioId" TEXT NOT NULL,
    "bloco" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,

    CONSTRAINT "Unidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Condomino" (
    "id" TEXT NOT NULL,
    "unidadeId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cpf" TEXT NOT NULL,
    "email" TEXT,
    "telefone" TEXT,
    "titular" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Condomino_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "perfil" "Perfil" NOT NULL,
    "condominioId" TEXT NOT NULL,
    "condominoId" TEXT,
    "oab" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxaCondominial" (
    "id" TEXT NOT NULL,
    "unidadeId" TEXT NOT NULL,
    "cobrancaId" TEXT NOT NULL,
    "competencia" CHAR(7) NOT NULL,
    "vencimento" DATE NOT NULL,
    "valorOriginal" DECIMAL(12,2) NOT NULL,
    "importacaoId" TEXT,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaxaCondominial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cobranca" (
    "id" TEXT NOT NULL,
    "unidadeId" TEXT NOT NULL,
    "situacao" "SituacaoCobranca" NOT NULL DEFAULT 'EM_ABERTO',
    "dataAbertura" DATE NOT NULL,
    "valorAtualizado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "dataCalculo" DATE,
    "calculoProvisorio" BOOLEAN NOT NULL DEFAULT false,
    "ultimaAcao" TEXT,
    "advogadoId" TEXT,
    "encaminhadaEm" TIMESTAMPTZ(3),
    "recebidaEm" TIMESTAMPTZ(3),
    "numeroProcesso" TEXT,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Cobranca_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notificacao" (
    "id" TEXT NOT NULL,
    "cobrancaId" TEXT NOT NULL,
    "tipo" "TipoNotificacao" NOT NULL,
    "canal" "CanalMensagem" NOT NULL,
    "dataEnvio" TIMESTAMPTZ(3) NOT NULL,
    "dataCiencia" TIMESTAMPTZ(3),
    "linkId" TEXT,
    "mensagemId" TEXT,

    CONSTRAINT "Notificacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropostaAcordo" (
    "id" TEXT NOT NULL,
    "cobrancaId" TEXT NOT NULL,
    "valorDebito" DECIMAL(12,2) NOT NULL,
    "percentualEntrada" DECIMAL(6,4) NOT NULL,
    "valorEntrada" DECIMAL(12,2) NOT NULL,
    "numeroParcelas" INTEGER NOT NULL,
    "valorParcela" DECIMAL(12,2) NOT NULL,
    "valorUltimaParcela" DECIMAL(12,2) NOT NULL,
    "dataEntrada" DATE NOT NULL,
    "situacao" "SituacaoProposta" NOT NULL DEFAULT 'PENDENTE',
    "motivoRecusa" TEXT,
    "criadaEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prazoResposta" DATE NOT NULL,
    "decididaEm" TIMESTAMPTZ(3),
    "decididaPorId" TEXT,

    CONSTRAINT "PropostaAcordo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Parcela" (
    "id" TEXT NOT NULL,
    "propostaId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "vencimento" DATE NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "situacao" "SituacaoParcela" NOT NULL DEFAULT 'A_VENCER',
    "pagaEm" DATE,

    CONSTRAINT "Parcela_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pagamento" (
    "id" TEXT NOT NULL,
    "cobrancaId" TEXT NOT NULL,
    "parcelaId" TEXT,
    "data" DATE NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "forma" "FormaPagamento" NOT NULL,
    "registradoPorId" TEXT,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pagamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dossie" (
    "id" TEXT NOT NULL,
    "cobrancaId" TEXT NOT NULL,
    "protocolo" TEXT NOT NULL,
    "dataGeracao" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "arquivoId" TEXT NOT NULL,

    CONSTRAINT "Dossie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AndamentoJudicial" (
    "id" TEXT NOT NULL,
    "cobrancaId" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "tipo" "TipoAndamento" NOT NULL,
    "numeroProcesso" TEXT,
    "descricao" TEXT NOT NULL,
    "registradoPorId" TEXT,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AndamentoJudicial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoHistorico" (
    "id" TEXT NOT NULL,
    "cobrancaId" TEXT NOT NULL,
    "dataHora" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuarioId" TEXT,
    "usuario" TEXT NOT NULL,
    "estadoAnterior" "SituacaoCobranca",
    "estadoNovo" "SituacaoCobranca",
    "tipo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "conteudo" JSONB,

    CONSTRAINT "EventoHistorico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IndiceMensal" (
    "id" TEXT NOT NULL,
    "indice" TEXT NOT NULL DEFAULT 'INPC',
    "competencia" CHAR(7) NOT NULL,
    "variacao" DECIMAL(12,8) NOT NULL,
    "fonte" TEXT NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IndiceMensal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaixaDeSaida" (
    "id" TEXT NOT NULL,
    "canal" "CanalMensagem" NOT NULL,
    "destinatario" TEXT NOT NULL,
    "assunto" TEXT NOT NULL,
    "corpo" TEXT NOT NULL,
    "link" TEXT,
    "cobrancaId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ENVIADA',
    "erro" TEXT,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CaixaDeSaida_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Arquivo" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" "TipoArquivo" NOT NULL,
    "mime" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "storage" TEXT NOT NULL DEFAULT 'PG',
    "chave" TEXT,
    "conteudo" BYTEA,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Arquivo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Importacao" (
    "id" TEXT NOT NULL,
    "condominioId" TEXT NOT NULL,
    "arquivoId" TEXT,
    "usuarioId" TEXT,
    "resumo" JSONB NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Importacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodigoVerificacao" (
    "id" TEXT NOT NULL,
    "unidadeId" TEXT NOT NULL,
    "codigoHash" TEXT NOT NULL,
    "expiraEm" TIMESTAMPTZ(3) NOT NULL,
    "usadoEm" TIMESTAMPTZ(3),
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodigoVerificacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IndicadorPainel" (
    "condominioId" TEXT NOT NULL,
    "dados" JSONB NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "IndicadorPainel_pkey" PRIMARY KEY ("condominioId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Condominio_cnpj_key" ON "Condominio"("cnpj");

-- CreateIndex
CREATE UNIQUE INDEX "Condominio_convencaoArquivoId_key" ON "Condominio"("convencaoArquivoId");

-- CreateIndex
CREATE UNIQUE INDEX "Condominio_ataArquivoId_key" ON "Condominio"("ataArquivoId");

-- CreateIndex
CREATE UNIQUE INDEX "Unidade_condominioId_codigo_key" ON "Unidade"("condominioId", "codigo");

-- CreateIndex
CREATE INDEX "Condomino_unidadeId_idx" ON "Condomino"("unidadeId");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_condominoId_key" ON "Usuario"("condominoId");

-- CreateIndex
CREATE INDEX "TaxaCondominial_cobrancaId_idx" ON "TaxaCondominial"("cobrancaId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxaCondominial_unidadeId_competencia_key" ON "TaxaCondominial"("unidadeId", "competencia");

-- CreateIndex
CREATE INDEX "Cobranca_situacao_idx" ON "Cobranca"("situacao");

-- CreateIndex
CREATE INDEX "Cobranca_unidadeId_idx" ON "Cobranca"("unidadeId");

-- CreateIndex
CREATE INDEX "Cobranca_advogadoId_idx" ON "Cobranca"("advogadoId");

-- CreateIndex
CREATE UNIQUE INDEX "Notificacao_linkId_key" ON "Notificacao"("linkId");

-- CreateIndex
CREATE UNIQUE INDEX "Notificacao_mensagemId_key" ON "Notificacao"("mensagemId");

-- CreateIndex
CREATE INDEX "Notificacao_cobrancaId_tipo_idx" ON "Notificacao"("cobrancaId", "tipo");

-- CreateIndex
CREATE INDEX "PropostaAcordo_cobrancaId_idx" ON "PropostaAcordo"("cobrancaId");

-- CreateIndex
CREATE INDEX "PropostaAcordo_situacao_idx" ON "PropostaAcordo"("situacao");

-- CreateIndex
CREATE UNIQUE INDEX "Parcela_propostaId_numero_key" ON "Parcela"("propostaId", "numero");

-- CreateIndex
CREATE INDEX "Pagamento_cobrancaId_idx" ON "Pagamento"("cobrancaId");

-- CreateIndex
CREATE UNIQUE INDEX "Dossie_cobrancaId_key" ON "Dossie"("cobrancaId");

-- CreateIndex
CREATE UNIQUE INDEX "Dossie_protocolo_key" ON "Dossie"("protocolo");

-- CreateIndex
CREATE UNIQUE INDEX "Dossie_arquivoId_key" ON "Dossie"("arquivoId");

-- CreateIndex
CREATE INDEX "AndamentoJudicial_cobrancaId_idx" ON "AndamentoJudicial"("cobrancaId");

-- CreateIndex
CREATE INDEX "EventoHistorico_cobrancaId_dataHora_idx" ON "EventoHistorico"("cobrancaId", "dataHora");

-- CreateIndex
CREATE UNIQUE INDEX "IndiceMensal_indice_competencia_key" ON "IndiceMensal"("indice", "competencia");

-- CreateIndex
CREATE INDEX "CaixaDeSaida_criadoEm_idx" ON "CaixaDeSaida"("criadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "Importacao_arquivoId_key" ON "Importacao"("arquivoId");

-- CreateIndex
CREATE INDEX "CodigoVerificacao_unidadeId_criadoEm_idx" ON "CodigoVerificacao"("unidadeId", "criadoEm");

-- AddForeignKey
ALTER TABLE "Condominio" ADD CONSTRAINT "Condominio_convencaoArquivoId_fkey" FOREIGN KEY ("convencaoArquivoId") REFERENCES "Arquivo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Condominio" ADD CONSTRAINT "Condominio_ataArquivoId_fkey" FOREIGN KEY ("ataArquivoId") REFERENCES "Arquivo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Unidade" ADD CONSTRAINT "Unidade_condominioId_fkey" FOREIGN KEY ("condominioId") REFERENCES "Condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Condomino" ADD CONSTRAINT "Condomino_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_condominioId_fkey" FOREIGN KEY ("condominioId") REFERENCES "Condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_condominoId_fkey" FOREIGN KEY ("condominoId") REFERENCES "Condomino"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxaCondominial" ADD CONSTRAINT "TaxaCondominial_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxaCondominial" ADD CONSTRAINT "TaxaCondominial_cobrancaId_fkey" FOREIGN KEY ("cobrancaId") REFERENCES "Cobranca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaxaCondominial" ADD CONSTRAINT "TaxaCondominial_importacaoId_fkey" FOREIGN KEY ("importacaoId") REFERENCES "Importacao"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cobranca" ADD CONSTRAINT "Cobranca_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cobranca" ADD CONSTRAINT "Cobranca_advogadoId_fkey" FOREIGN KEY ("advogadoId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notificacao" ADD CONSTRAINT "Notificacao_cobrancaId_fkey" FOREIGN KEY ("cobrancaId") REFERENCES "Cobranca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notificacao" ADD CONSTRAINT "Notificacao_mensagemId_fkey" FOREIGN KEY ("mensagemId") REFERENCES "CaixaDeSaida"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropostaAcordo" ADD CONSTRAINT "PropostaAcordo_cobrancaId_fkey" FOREIGN KEY ("cobrancaId") REFERENCES "Cobranca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropostaAcordo" ADD CONSTRAINT "PropostaAcordo_decididaPorId_fkey" FOREIGN KEY ("decididaPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Parcela" ADD CONSTRAINT "Parcela_propostaId_fkey" FOREIGN KEY ("propostaId") REFERENCES "PropostaAcordo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pagamento" ADD CONSTRAINT "Pagamento_cobrancaId_fkey" FOREIGN KEY ("cobrancaId") REFERENCES "Cobranca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pagamento" ADD CONSTRAINT "Pagamento_parcelaId_fkey" FOREIGN KEY ("parcelaId") REFERENCES "Parcela"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pagamento" ADD CONSTRAINT "Pagamento_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dossie" ADD CONSTRAINT "Dossie_cobrancaId_fkey" FOREIGN KEY ("cobrancaId") REFERENCES "Cobranca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dossie" ADD CONSTRAINT "Dossie_arquivoId_fkey" FOREIGN KEY ("arquivoId") REFERENCES "Arquivo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AndamentoJudicial" ADD CONSTRAINT "AndamentoJudicial_cobrancaId_fkey" FOREIGN KEY ("cobrancaId") REFERENCES "Cobranca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AndamentoJudicial" ADD CONSTRAINT "AndamentoJudicial_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoHistorico" ADD CONSTRAINT "EventoHistorico_cobrancaId_fkey" FOREIGN KEY ("cobrancaId") REFERENCES "Cobranca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaixaDeSaida" ADD CONSTRAINT "CaixaDeSaida_cobrancaId_fkey" FOREIGN KEY ("cobrancaId") REFERENCES "Cobranca"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Importacao" ADD CONSTRAINT "Importacao_condominioId_fkey" FOREIGN KEY ("condominioId") REFERENCES "Condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Importacao" ADD CONSTRAINT "Importacao_arquivoId_fkey" FOREIGN KEY ("arquivoId") REFERENCES "Arquivo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodigoVerificacao" ADD CONSTRAINT "CodigoVerificacao_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IndicadorPainel" ADD CONSTRAINT "IndicadorPainel_condominioId_fkey" FOREIGN KEY ("condominioId") REFERENCES "Condominio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
