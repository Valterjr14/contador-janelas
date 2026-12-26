// gera dados fictícios para testar o contador com volume.
// uso: bun run gerar-dados [quantidade] [pasta]
import { mkdir } from "node:fs/promises";
import type { Clinica } from "./janelas";
import type { Entrada } from "./atendimento";

const quantidade = Number(process.argv[2] ?? 1_000_000);
const pasta = process.argv[3] ?? "dados";

// gerador de números pseudoaleatórios com semente fixa:
// a mesma semente sempre gera os mesmos dados, o que facilita reproduzir um teste.
function criaAleatorio(semente: number) {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const aleatorio = criaAleatorio(42);
const inteiro = (min: number, max: number) => min + Math.floor(aleatorio() * (max - min + 1));

// clinicas fictícias, com fusos horários diferentes, para testar a função mesNoFuso.
const clinicas: Clinica[] = [
  { id: "c1", timezone: "America/Sao_Paulo", professionals: 3, quotaPerProfessional: 100, overageCents: 50 },
  { id: "c2", timezone: "America/Manaus", professionals: 2, quotaPerProfessional: 50, overageCents: 50 },
];

const PACIENTES_POR_CLINICA = 20_000;
const INICIO = Date.parse("2027-03-01T00:00:00-03:00");
const DIAS = 31;

// deslocamento de acordo com a localização da clínica, para gerar horários de envio de mensagens coerentes com o fuso horário.
const deslocamentoHoras: Record<string, number> = {
  c1: -3, // são paulo, igual a brasília
  c2: -4, // manaus
};


// gera horário ISO de acordo com o deslocamento da clínica.
function horarioIso(ts: number, offsetHoras: number): string {
  const local = new Date(ts + offsetHoras * 3600_000);
  const sinal = offsetHoras < 0 ? "-" : "+";
  const abs = String(Math.abs(offsetHoras)).padStart(2, "0");
  return local.toISOString().slice(0, 19) + `${sinal}${abs}:00`;
}

// gera mensagens de pacientes, clínicas e handoffs, com horários aleatórios dentro do mês de março de 2027.
const entradas: Entrada[] = [];
for (let i = 1; i <= quantidade; i++) {
  const ci = inteiro(0, clinicas.length - 1);
  const clinica = clinicas[ci]!;
  // paciente aleatório dentro de uma determinada clínica
  const paciente = ci * PACIENTES_POR_CLINICA + inteiro(0, PACIENTES_POR_CLINICA - 1);
  const ts = INICIO + Math.floor(aleatorio() * DIAS * 86_400_000);
  const telefone = `+5511${String(paciente).padStart(8, "0")}`;

  // manda mensagens de pacientes e clinicas para o array
  entradas.push({
    id: `m${i}`,
    clinicId: clinica.id,
    patientPhone: telefone,
    from: aleatorio() < 0.7 ? "patient" : "clinic",
    sentAt: horarioIso(ts, deslocamentoHoras[clinica.id]!), // fora de ordem de propósito, para testar a ordenação
  });

  // com 5% de chance, a conversa passa para um atendente (humano ou robô)
  if (aleatorio() < 0.05) {
    entradas.push({
      type: "handoff",
      id: `h${i}`,
      clinicId: clinica.id,
      patientPhone: telefone,
      to: aleatorio() < 0.5 ? "human" : "bot",
      sentAt: horarioIso(ts + 60_000, deslocamentoHoras[clinica.id]!),
    });
  }
}

// salva na pasta especificada, criando a pasta se não existir.
await mkdir(pasta, { recursive: true });
await Bun.write(`${pasta}/clinicas.json`, JSON.stringify(clinicas, null, 2));
await Bun.write(`${pasta}/mensagens.json`, JSON.stringify(entradas));
console.log(`${quantidade} mensagens geradas em ${pasta}/`);
