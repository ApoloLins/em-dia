import { Logo } from '@/components/Logo';

/** Portal do condômino: layout de celular a partir de 360 px (RNF03). */
export default function LayoutCondomino({ children }: { children: React.ReactNode }) {
  return (
    <div className="mobile">
      <div className="hd">
        <div className="brand">
          <Logo />
          Em Dia
        </div>
        <div style={{ fontSize: 13, opacity: 0.85 }}>Residencial Jardim das Mangueiras</div>
      </div>
      <div className="bd">{children}</div>
    </div>
  );
}
