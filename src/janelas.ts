export type Mensagem = {
  id: string;
  clinicId: string;
  patientPhone: string;
  from: "patient" | "clinic";
  sentAt: string;
};

export type Clinica = {
  id: string;
  timezone: string;
  professionals: number;
  quotaPerProfessional: number;
  overageCents: number;
};

export type Relatorio = {
  clinicId: string;
  month: string;
  windows: number;
  retomadas: number;
  quota: number;
  overage: number;
  overageCents: number;
};

export type JanelaAberta = {
  clinicId: string;
  patientPhone: string;
  month: string;
  ts: number;
  retomada: boolean;
};

const JANELA_MS = 24 * 60 * 60 * 1000;

// um formatador por fuso horário
const formatadores = new Map<string, Intl.DateTimeFormat>();

// devolve "AAAA-MM" para o instante `ts`, no fuso `timezone`.
export function mesNoFuso(ts: number, timezone: string): string {
  let formatador = formatadores.get(timezone);
  if (!formatador) {
    formatador = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
    });
    formatadores.set(timezone, formatador);
  }
  const partes = formatador.formatToParts(ts);
  const ano = partes.find((p) => p.type === "year")?.value;
  const mes = partes.find((p) => p.type === "month")?.value;
  if (!ano || !mes) throw new Error(`não consegui obter o mês para o fuso ${timezone}`);
  return `${ano}-${mes}`;
}

/*
  conta as janelas de conversa de cada clínica por mês e calcula o excedente.
  Regra: uma janela abre quando o PACIENTE escreve e a mensagem anterior DELE, na mesma conversa, foi há mais de 24h (ou não existe).
  Retomada: uma janela é retomada quando, além disso, NENHUMA mensagem (de ninguém) foi trocada
  na conversa há mais de 24h. A primeira janela da conversa nunca é retomada.
  mensagens da clínica não abrem nem fecham janela.
 */
export function abrirJanelas(mensagens: Mensagem[], clinicas: Clinica[]): JanelaAberta[] {
  const clinicasPorId = new Map(clinicas.map((c) => [c.id, c]));

  // 1. remove duplicadas (mesmo id) e converte o horário para milissegundos.
  const vistas = new Set<string>();
  const unicas: (Mensagem & { ts: number })[] = [];
  for (const m of mensagens) {
    if (vistas.has(m.id)) continue;
    vistas.add(m.id);

    const ts = Date.parse(m.sentAt);
    if (Number.isNaN(ts)) throw new Error(`sentAt inválido na mensagem ${m.id}`);
    if (!clinicasPorId.has(m.clinicId)) throw new Error(`clínica desconhecida: ${m.clinicId}`);

    unicas.push({ ...m, ts });
  }

  // 2. ordena pelo horário real ou por id, porque as mensagens podem chegar fora de ordem.
  unicas.sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id));

  // 3. percorre as mensagens e abre janelas.
  // armazena o horário da última mensagem enviada por cada paciente em cada clínica.
  const ultimaDoPaciente = new Map<string, number>(); // chave map = "clinica|telefone" -> valor = ts
  const ultimaDaConversa = new Map<string, number>(); // "clinica|telefone" -> ts, de qualquer remetente
  const janelas: JanelaAberta[] = [];

  for (const m of unicas) {
    const conversa = `${m.clinicId}|${m.patientPhone}`;
    const ultimaQualquer = ultimaDaConversa.get(conversa);
    ultimaDaConversa.set(conversa, m.ts);
    
    if (m.from !== "patient") continue;

    const anterior = ultimaDoPaciente.get(conversa);
    ultimaDoPaciente.set(conversa, m.ts);

    // "mais de 24h" é estrito: exatamente 24h ainda não abre janela.
    const abreJanela = anterior === undefined || m.ts - anterior > JANELA_MS;
    if (!abreJanela) continue;

    const retomada =
      anterior !== undefined && ultimaQualquer !== undefined && m.ts - ultimaQualquer > JANELA_MS;

    const clinica = clinicasPorId.get(m.clinicId)!;
    janelas.push({
      clinicId: m.clinicId,
      patientPhone: m.patientPhone,
      month: mesNoFuso(m.ts, clinica.timezone),
      ts: m.ts,
      retomada,
    });
  }

  return janelas;
}

/*
  conta as janelas de conversa de cada clínica por mês e calcula o excedente.
 */
export function contarJanelas(mensagens: Mensagem[], clinicas: Clinica[]): Relatorio[] {
  const clinicasPorId = new Map(clinicas.map((c) => [c.id, c]));

  // 1. agrupa as janelas por clínica e mês.
  const contagem = new Map<string, { clinicId: string; month: string; windows: number; retomadas: number }>();
  for (const j of abrirJanelas(mensagens, clinicas)) {
    const chave = `${j.clinicId}|${j.month}`;
    const atual = contagem.get(chave);
    if (atual) {
      atual.windows += 1;
      if (j.retomada) atual.retomadas += 1;
    } else {
      contagem.set(chave, {
        clinicId: j.clinicId,
        month: j.month,
        windows: 1,
        retomadas: j.retomada ? 1 : 0,
      });
    }
  }
  // 4. aplica a cota e o excedente (tudo em centavos inteiros).
  const relatorios: Relatorio[] = [];
  for (const { clinicId, month, windows, retomadas } of contagem.values()) {
    const clinica = clinicasPorId.get(clinicId)!;
    const quota = clinica.quotaPerProfessional * clinica.professionals;
    const overage = Math.max(0, windows - quota);
    relatorios.push({
      clinicId,
      month,
      windows,
      retomadas,
      quota,
      overage,
      overageCents: overage * clinica.overageCents,
    });
  }

  return relatorios.sort(
    (a, b) => a.clinicId.localeCompare(b.clinicId) || a.month.localeCompare(b.month),
  );
}
