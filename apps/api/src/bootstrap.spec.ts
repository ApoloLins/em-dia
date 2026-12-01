import { origensWeb } from './bootstrap';

describe('origens do web (CORS)', () => {
  it('completa o host vindo do Render com https e aceita várias origens', () => {
    expect(origensWeb('emdia-web.onrender.com')).toEqual(['https://emdia-web.onrender.com']);
    expect(origensWeb('http://localhost:3000/, https://emdia.com.br')).toEqual([
      'http://localhost:3000',
      'https://emdia.com.br',
    ]);
  });
});
