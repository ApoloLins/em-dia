import { Erro, Shell, Topo } from '@/components/ui';
import { Carteira, Caso } from '@/components/Carteira';
import { apiGet } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** TL08 · Carteira judicial (advogado): só os casos encaminhados a ele. */
export default async function TL08() {
  const r = await apiGet<Caso[]>('/judicial/casos');
  if (!r.ok) return <Erro mensagem={r.mensagem} />;
  return (
    <Shell perfil="ADVOGADO" ativo="/judicial">
      <Topo
        code="TL08 · Advogado"
        titulo="Carteira judicial"
        sub="Casos encaminhados pelo Residencial Jardim das Mangueiras"
      />
      {r.data.length === 0 ? (
        <div className="note">Nenhum caso encaminhado.</div>
      ) : (
        <Carteira casos={r.data} />
      )}
    </Shell>
  );
}
