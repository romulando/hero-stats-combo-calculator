// Versão do formato do payload de /api/dota (heróis + habilidades normalizados).
// AUMENTE este número sempre que mudar os campos de Hero/AbilityDef que vêm do servidor:
// o navegador descarta o cache local com versão diferente e o servidor refaz o cache em memória.
// (Arquivo sem dependências, para poder ser importado no cliente.)
export const PAYLOAD_SCHEMA = 10; // 10: habilidades com os arquivos do jogo em primeiro lugar
