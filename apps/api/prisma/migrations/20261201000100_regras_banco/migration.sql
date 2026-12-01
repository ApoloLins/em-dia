-- ============================================================
-- Regras garantidas pelo próprio banco (não dependem do código da aplicação)
-- ============================================================

-- RNF05 / ADR03: EventoHistorico é somente de inserção.
-- Qualquer UPDATE, DELETE ou TRUNCATE gera exceção. Este é o teste de aceite do RNF05.
CREATE OR REPLACE FUNCTION evento_historico_imutavel() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'EventoHistorico é somente de inserção (RNF05): % não permitido', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_evento_historico_sem_update_delete
  BEFORE UPDATE OR DELETE ON "EventoHistorico"
  FOR EACH ROW EXECUTE FUNCTION evento_historico_imutavel();

CREATE TRIGGER trg_evento_historico_sem_truncate
  BEFORE TRUNCATE ON "EventoHistorico"
  FOR EACH STATEMENT EXECUTE FUNCTION evento_historico_imutavel();

-- Defesa adicional prevista no D06 (permissão negada). No Render a aplicação usa o
-- dono do banco, para quem o REVOKE não vale; por isso a garantia real é o trigger acima.
REVOKE UPDATE, DELETE, TRUNCATE ON "EventoHistorico" FROM PUBLIC;

-- Uma única cobrança aberta por unidade (as quitadas e encerradas ficam no histórico).
CREATE UNIQUE INDEX "Cobranca_unidade_ativa_key"
  ON "Cobranca" ("unidadeId")
  WHERE "situacao" NOT IN ('QUITADA', 'ENCERRADA');

-- RGN03: uma proposta pendente por cobrança (CA05.3).
CREATE UNIQUE INDEX "PropostaAcordo_pendente_por_cobranca_key"
  ON "PropostaAcordo" ("cobrancaId")
  WHERE "situacao" = 'PENDENTE';

-- Valores nunca negativos.
ALTER TABLE "TaxaCondominial" ADD CONSTRAINT "TaxaCondominial_valor_positivo" CHECK ("valorOriginal" > 0);
ALTER TABLE "Pagamento" ADD CONSTRAINT "Pagamento_valor_positivo" CHECK ("valor" > 0);
ALTER TABLE "Parcela" ADD CONSTRAINT "Parcela_valor_positivo" CHECK ("valor" > 0);
