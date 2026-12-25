// Run only in your own trusted local terminal. No API key is stored in files.
import { createDecartClient } from "@decartai/sdk";

function privateInput(prompt) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || !input.setRawMode) {
      reject(new Error("Execute em um terminal interativo ou configure DECART_API_KEY apenas no ambiente local."));
      return;
    }
    process.stdout.write(prompt);
    let value = "";
    const done = () => { input.setRawMode(false); input.pause(); input.removeListener("data", onData); process.stdout.write("\n"); };
    const onData = buffer => {
      for (const c of buffer.toString("utf8")) {
        if (c === "\x03") { done(); reject(new Error("Cancelado.")); return; }
        if (c === "\r" || c === "\n") { done(); resolve(value.trim()); return; }
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else if (c >= " ") value += c;
      }
    };
    input.setRawMode(true); input.resume(); input.on("data", onData);
  });
}

let key = process.env.DECART_API_KEY || "";
try {
  if (!key) key = await privateInput("Chave Decart (não será exibida): ");
  if (!key) throw new Error("Chave vazia.");
  const client = createDecartClient({ apiKey: key, telemetry: false });
  key = "";
  const result = await client.tokens.create({
    expiresIn: 300,
    allowedModels: ["lucy-2.6"],
    allowedOrigins: ["https://player22-code.github.io"],
    constraints: { realtime: { maxSessionDuration: 120 } }
  });
  if (!result.apiKey) throw new Error("Token não retornado.");
  console.log("\nToken temporário (copie apenas para a aba Transformação IA):\n" + result.apiKey);
  console.log("\nExpiração: " + result.expiresAt);
} catch {
  console.error("Não foi possível gerar o token. Confira a chave, a conta, as permissões e a internet. Nenhuma chave foi gravada.");
  process.exitCode = 1;
} finally { key = ""; }
