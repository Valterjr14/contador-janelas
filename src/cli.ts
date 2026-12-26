// uso: bun run relatorio <mensagens.json> <clinicas.json>
import { contarComAtendimento, type Entrada } from "./atendimento";
import type { Clinica } from "./janelas";

// formata centavos para real, com símbolo R$ e vírgula decimal, para exibir no relatório.
const formatadorReal = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function centavosParaReal(centavos: number): string {
  return formatadorReal.format(centavos / 100);
}

const [arquivoMensagens, arquivoClinicas] = process.argv.slice(2);

if (!arquivoMensagens || !arquivoClinicas) {
  console.error("Uso: bun run relatorio <mensagens.json> <clinicas.json>");
  process.exit(1);
}

try {
const mensagens = (await Bun.file(arquivoMensagens).json()) as Entrada[];
  const clinicas = (await Bun.file(arquivoClinicas).json()) as Clinica[];

  const inicio = performance.now();
  const relatorio = contarComAtendimento(mensagens, clinicas);
  const segundos = ((performance.now() - inicio) / 1000).toFixed(2);

  const saida = relatorio.map((r) => ({
    ...r,
    valor: centavosParaReal(r.overageCents),
  }));

  // o relatório vai para stdout, para dar para salvar em arquivo.
  // o tempo vai para stderr, para não misturar com o JSON, mesmo que não seja um erro.
  console.log(JSON.stringify(saida, null, 2));
  console.error(`${mensagens.length} mensagens processadas em ${segundos}s`);
} catch (erro) {
  console.error(`Erro: ${(erro as Error).message}`);
  process.exit(1);
}
