import { describe, expect, test } from "bun:test";
import { contarJanelas, mesNoFuso, type Clinica, type Mensagem } from "./janelas";

const clinica: Clinica = {
  id: "c1",
  timezone: "America/Sao_Paulo",
  professionals: 3,
  quotaPerProfessional: 100,
  overageCents: 50,
};

// telefone e horário inventados
function msg(
  id: string,
  from: "patient" | "clinic",
  sentAt: string,
  patientPhone = "+5511900000001",
): Mensagem {
  return { id, clinicId: "c1", patientPhone, from, sentAt };
}

const janelasDoMes = (mensagens: Mensagem[]) =>
  contarJanelas(mensagens, [clinica]).reduce((total, r) => total + r.windows, 0);

// casos de abertura de janela
describe("abertura de janela", () => {
  test("primeira mensagem do paciente na conversa abre janela", () => {
    const r = contarJanelas([msg("m1", "patient", "2027-03-01T09:00:00-03:00")], [clinica]);
    expect(r).toHaveLength(1);
    expect(r[0]?.windows).toBe(1);
  });

  // paciente escreve com menos de 24h de intervalo: não abre nova janela
  test("paciente escrevendo de novo com 23h59 de intervalo NÃO abre janela", () => {
    const r = janelasDoMes([
      msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
      msg("m2", "patient", "2027-03-02T08:59:00-03:00"),
    ]);
    expect(r).toBe(1);
  });

  // paciente escreve com mais de 24h de intervalo: abre nova janela
  test("paciente escrevendo de novo com 24h01 de intervalo abre nova janela", () => {
    const r = janelasDoMes([
      msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
      msg("m2", "patient", "2027-03-02T09:01:00-03:00"),
    ]);
    expect(r).toBe(2);
  });

  // paciente escreve com exatamente 24h de intervalo: não abre nova janela
  test("exatamente 24h não abre janela, porque a regra é 'mais de 24h'", () => {
    const r = janelasDoMes([
      msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
      msg("m2", "patient", "2027-03-02T09:00:00-03:00"),
    ]);
    expect(r).toBe(1);
  });

  // resposta da clínica não abre janela nem reinicia a contagem de 24h
  test("mensagens da clínica não abrem nem reiniciam a contagem", () => {
    const r = janelasDoMes([
      msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
      msg("m2", "clinic", "2027-03-01T09:01:00-03:00"),
      msg("m3", "patient", "2027-03-01T10:00:00-03:00"),
    ]);
    expect(r).toBe(1);
  });

  // paciente responde a um lembrete da clínica, mas ele escreveu há menos de 24h: não abre janela
  test("resposta do paciente a um lembrete da clínica abre janela se ele não escrevia há mais de 24h", () => {
    const r = janelasDoMes([
      msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
      msg("m2", "clinic", "2027-03-02T09:00:00-03:00"), // lembrete da clinica
      msg("m3", "patient", "2027-03-02T09:30:00-03:00"), // resposta: 24h30 depois da última dele
    ]);
    expect(r).toBe(2);
  });
});

// fuso horário e virada de mês
describe("fuso horário e virada de mês", () => {
  // paciente escreve às 23h do dia 31, no fuso da clínica: conta para o mês correto
  test("janela aberta às 23h do dia 31 conta em março, no fuso da clínica", () => {
    const r = contarJanelas([msg("m1", "patient", "2027-03-31T23:00:00-03:00")], [clinica]);
    expect(r[0]?.month).toBe("2027-03");
  });

  // mesNoFuso usa o fuso da clínica, não o do servidor. Se o servidor estiver em UTC, a mensagem acima seria 2027-04-01T02:00:00Z, ou seja, abril.
  test("mesNoFuso usa o fuso informado, não o do servidor", () => {
    const ts = Date.parse("2027-03-31T23:00:00-03:00");
    expect(mesNoFuso(ts, "America/Sao_Paulo")).toBe("2027-03");
    expect(mesNoFuso(ts, "UTC")).toBe("2027-04");
  });
});

// caso de entrada desordenada e duplicada
describe("entrada desordenada e duplicada", () => {
  // mensagens fora de ordem devem dar o mesmo resultado que em ordem
  test("mensagens fora de ordem dão o mesmo resultado que em ordem", () => {
    const emOrdem = [
      msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
      msg("m2", "patient", "2027-03-02T09:01:00-03:00"),
    ];
    const invertidas = [...emOrdem].reverse();
    expect(janelasDoMes(invertidas)).toBe(janelasDoMes(emOrdem));
    expect(janelasDoMes(invertidas)).toBe(2);
  });

  // mensagens duplicadas (mesmo id) devem ser contadas apenas uma vez
  test("mensagem duplicada (mesmo id) é contada uma vez", () => {
    const r = janelasDoMes([
      msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
      msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
    ]);
    expect(r).toBe(1);
  });
});

// clinica desconhecida ou sentAt inválido devem lançar erro
describe("erros de entrada", () => {
  // mensagem com sentAt inválido deve lançar erro
  test("mensagem com sentAt inválido lança erro", () => {
    expect(() =>
      contarJanelas([
        msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
        msg("m2", "patient", "invalido")], [clinica]),
    ).toThrow(/sentAt inválido/);
  });

  // mensagem com clínica desconhecida deve lançar erro
  test("mensagem com clínica desconhecida lança erro", () => {
    expect(() =>
      contarJanelas([
        msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
        { ...msg("m2", "patient", "2027-03-02T09:01:00-03:00"), clinicId: "desconhecida" }], [clinica]),
    ).toThrow(/clínica desconhecida/);
  });
});

// cota e excedente
describe("cota e excedente", () => {
  // cota = quotaPerProfessional × professionals
  test("excedente é calculado em centavos inteiros", () => {
    // cota = 100 × 3 = 300
    // criamos 302 pacientes diferentes, cada um abrindo uma janela, então excedente = 2
    const mensagens: Mensagem[] = Array.from({ length: 302 }, (_, i) =>
      msg(`m${i}`, "patient", "2027-03-10T10:00:00-03:00", `+5511900${String(i).padStart(5, "0")}`),
    );
    const [r] = contarJanelas(mensagens, [clinica]);
    expect(r).toMatchObject({
      windows: 302,
      quota: 300,
      overage: 2,
      overageCents: 100,
    });
  });
});

// retomada de conversa: o paciente volta depois de mais de 24h sem nenhuma mensagem na conversa
describe("retomada de conversa", () => {
  test("paciente volta depois de mais de 24h sem nenhuma mensagem: é retomada", () => {
    const [r] = contarJanelas(
      [
        msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
        msg("m2", "patient", "2027-03-03T09:00:00-03:00"),
      ],
      [clinica],
    );
    expect(r).toMatchObject({ windows: 2, retomadas: 1 });
  });

  test("primeira janela da conversa não é retomada", () => {
    const [r] = contarJanelas([msg("m1", "patient", "2027-03-01T09:00:00-03:00")], [clinica]);
    expect(r).toMatchObject({ windows: 1, retomadas: 0 });
  });

  test("janela após lembrete da clínica não é retomada, porque a conversa não ficou parada", () => {
    const [r] = contarJanelas(
      [
        msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
        msg("m2", "clinic", "2027-03-02T09:00:00-03:00"), // lembrete
        msg("m3", "patient", "2027-03-02T09:30:00-03:00"), // resposta: janela, mas há só 30min da última mensagem
      ],
      [clinica],
    );
    expect(r).toMatchObject({ windows: 2, retomadas: 0 });
  });

  test("retomada no limite de 24h01 sem nenhuma mensagem da conversa", () => {
    const [r] = contarJanelas(
      [
        msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
        msg("m2", "patient", "2027-03-02T09:01:00-03:00"),
      ],
      [clinica],
    );
    expect(r).toMatchObject({ windows: 2, retomadas: 1 });
  });
});
