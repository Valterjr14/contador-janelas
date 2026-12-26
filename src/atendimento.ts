import { abrirJanelas, contarJanelas, type Clinica, type Mensagem, type Relatorio } from "./janelas";

// evento de passagem de atendimento: não é mensagem e não conta para as 24h.
export type Handoff = {
  type: "handoff";
  id: string;
  clinicId: string;
  patientPhone: string;
  to: "human" | "bot";
  sentAt: string;
};

export type Entrada = Mensagem | Handoff;

export type RelatorioComAtendimento = Relatorio & { voltasAoRobo: number };

type Evento =
  | { ts: number; tipo: "handoff"; conversa: string; to: "human" | "bot" }
  | { ts: number; tipo: "janela"; conversa: string; clinicId: string; month: string; retomada: boolean };

/**
 * Conta as janelas como `contarJanelas`, e também conta as voltas ao robô.
 *
 * Cada conversa começa com o robô. Um handoff muda quem atende. Quando uma janela retomada
 * acontece com a conversa em "human", ela conta como volta ao robô e a conversa volta para "bot".
 */
export function contarComAtendimento(entradas: Entrada[], clinicas: Clinica[]): RelatorioComAtendimento[] {
  const mensagens = entradas.filter((e): e is Mensagem => !("type" in e));
  const handoffs = entradas.filter((e): e is Handoff => "type" in e);
  const clinicasIds = new Set(clinicas.map((c) => c.id));

  // monta a linha do tempo com handoffs e janelas.
  const eventos: Evento[] = [];

  const vistos = new Set<string>();
  for (const h of handoffs) {
    if (vistos.has(h.id)) continue;
    vistos.add(h.id);

    const ts = Date.parse(h.sentAt);
    if (Number.isNaN(ts)) throw new Error(`sentAt inválido no handoff ${h.id}`);
    if (!clinicasIds.has(h.clinicId)) throw new Error(`clínica desconhecida: ${h.clinicId}`);

    eventos.push({ ts, tipo: "handoff", conversa: `${h.clinicId}|${h.patientPhone}`, to: h.to });
  }

  for (const j of abrirJanelas(mensagens, clinicas)) {
    eventos.push({
      ts: j.ts,
      tipo: "janela",
      conversa: `${j.clinicId}|${j.patientPhone}`,
      clinicId: j.clinicId,
      month: j.month,
      retomada: j.retomada,
    });
  }

  // ordena pelo horário. Em empate, o handoff vem antes da janela.
  eventos.sort((a, b) => a.ts - b.ts || (a.tipo === b.tipo ? 0 : a.tipo === "handoff" ? -1 : 1));

  // percorre a linha do tempo e conta as voltas ao robô.
  const estado = new Map<string, "bot" | "human">();
  const voltas = new Map<string, number>(); // "clinica|mês" -> total

  for (const ev of eventos) {
    if (ev.tipo === "handoff") {
      estado.set(ev.conversa, ev.to);
      continue;
    }
    if (ev.retomada && estado.get(ev.conversa) === "human") {
      estado.set(ev.conversa, "bot");
      const chave = `${ev.clinicId}|${ev.month}`;
      voltas.set(chave, (voltas.get(chave) ?? 0) + 1);
    }
  }

  // junta com o relatório normal, que já tem cota e excedente.
  return contarJanelas(mensagens, clinicas).map((r) => ({
    ...r,
    voltasAoRobo: voltas.get(`${r.clinicId}|${r.month}`) ?? 0,
  }));
}