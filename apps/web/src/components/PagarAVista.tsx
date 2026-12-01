'use client';

import { useState } from 'react';

/** UC05 FA 3a: condômino prefere pagar à vista. */
export function PagarAVista() {
  const [ok, setOk] = useState(false);
  if (ok)
    return (
      <div className="ok">
        Solicitação enviada. A administradora enviará o boleto à vista para o seu e-mail.
      </div>
    );
  return (
    <button className="btn sec full" onClick={() => setOk(true)}>
      Pagar à vista
    </button>
  );
}
