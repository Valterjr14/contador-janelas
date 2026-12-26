import { describe, expect, test } from "bun:test";
import { contarComAtendimento, type Handoff } from "./atendimento";
import type { Clinica, Mensagem } from "./janelas";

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

const handoff = (id: string, to: "human" | "bot", sentAt: string): Handoff => ({
  type: "handoff",
  id,
  clinicId: "c1",
  patientPhone: "+5511900000001",
  to,
  sentAt,
});

describe("atendimento humano", () => {
  test("conversa com humano que volta depois de 24h sem mensagem volta ao robô", () => {
    const [r] = contarComAtendimento(
      [
        msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
        handoff("h1", "human", "2027-03-01T09:10:00-03:00"),
        msg("m2", "patient", "2027-03-03T09:00:00-03:00"),
      ],
      [clinica],
    );
    expect(r).toMatchObject({ windows: 2, retomadas: 1, voltasAoRobo: 1 });
  });

  test("humano continua atendendo até a próxima retomada", () => {
    const [r] = contarComAtendimento(
      [
        msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
        handoff("h1", "human", "2027-03-01T09:10:00-03:00"),
        msg("m2", "clinic", "2027-03-02T09:00:00-03:00"), // resposta do atendente
        msg("m3", "patient", "2027-03-02T09:30:00-03:00"), // janela, mas não é retomada
        msg("m4", "patient", "2027-03-04T09:30:00-03:00"), // retomada: volta ao robô
      ],
      [clinica],
    );
    expect(r).toMatchObject({ windows: 3, retomadas: 1, voltasAoRobo: 1 });
  });

  test("conversa com robô que volta depois de 24h não conta como volta ao robô", () => {
    const [r] = contarComAtendimento(
      [
        msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
        msg("m2", "patient", "2027-03-03T09:00:00-03:00"),
      ],
      [clinica],
    );
    expect(r).toMatchObject({ retomadas: 1, voltasAoRobo: 0 });
  });

  test("handoff para o robô antes da retomada cancela o estado humano", () => {
    const [r] = contarComAtendimento(
      [
        msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
        handoff("h1", "human", "2027-03-01T09:10:00-03:00"),
        handoff("h2", "bot", "2027-03-01T09:20:00-03:00"),
        msg("m2", "patient", "2027-03-03T09:00:00-03:00"),
      ],
      [clinica],
    );
    expect(r).toMatchObject({ retomadas: 1, voltasAoRobo: 0 });
  });

  test("handoff não reinicia a contagem de 24h", () => {
    // Só o handoff aconteceu no meio: a retomada continua valendo, porque ninguém escreveu.
    const [r] = contarComAtendimento(
      [
        msg("m1", "patient", "2027-03-01T09:00:00-03:00"),
        handoff("h1", "human", "2027-03-02T09:00:00-03:00"),
        msg("m2", "patient", "2027-03-03T09:00:00-03:00"),
      ],
      [clinica],
    );
    expect(r).toMatchObject({ retomadas: 1, voltasAoRobo: 1 });
  });

  test("handoff de clínica desconhecida lança erro", () => {
    expect(() =>
      contarComAtendimento(
        [{ ...handoff("h1", "human", "2027-03-01T09:10:00-03:00"), clinicId: "desconhecida" }],
        [clinica],
      ),
    ).toThrow(/clínica desconhecida/);
  });
});