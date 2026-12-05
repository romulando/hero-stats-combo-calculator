// Lê o Dota 2 instalado (somente leitura). A busca da pasta e a leitura ficam em src/lib/vpk.ts.
//   npm run extract:vpk   → atualiza o cache do app e a reserva do repositório (src/data/vpk/)
//   --cache               → só o cache (roda sozinho antes de `npm run dev` e `npm start`; nunca derruba o servidor)
import fs from "node:fs";
import path from "node:path";
import { refreshVpkCache } from "../src/lib/vpkCache";

const cacheOnly = process.argv.includes("--cache");
try {
  const { source, gameDir, gameFilesDate, heroes, abilities } = refreshVpkCache();
  console.log(`[vpk] ${Object.keys(heroes).length} heróis e ${Object.keys(abilities).length} habilidades lidos de ${gameDir}`);
  if (!cacheOnly) {
    const out = path.join(process.cwd(), "src/data/vpk");
    const meta = { source, gameFilesDate };
    fs.writeFileSync(path.join(out, "heroes.json"), JSON.stringify({ ...meta, heroes }, null, 1) + "\n");
    fs.writeFileSync(path.join(out, "abilities.json"), JSON.stringify({ ...meta, abilities }, null, 1) + "\n");
    console.log("[vpk] reserva atualizada em src/data/vpk/");
  }
} catch (err) {
  console.warn(`[vpk] não foi possível ler o jogo: ${(err as Error).message}. O app usa os dados já salvos.`);
  if (!cacheOnly) process.exitCode = 1;
}
