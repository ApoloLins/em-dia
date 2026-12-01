'use client';

export function SairBotao() {
  return (
    <button
      className="btn ghost"
      style={{ color: '#fff', padding: 0 }}
      onClick={async () => {
        await fetch('/api/auth/logout', { method: 'POST' });
        window.location.href = '/';
      }}
    >
      Trocar perfil
    </button>
  );
}
