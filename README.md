# Contador de janelas de conversa

Desafio da vaga de Software Engineer Intern (Analu). Conta as janelas de conversa de cada clínica por mês, identifica as voltas ao robô após atendimento humano e calcula o excedente da cota, em centavos e em reais.

## Como rodar

Pré-requisito: [Bun](https://bun.sh).

```bash
bun install
bun test                                                     # roda os testes
bun run gerar-dados 1000000                                  # gera dados fictícios (dados/)
bun run relatorio dados/mensagens.json dados/clinicas.json   # gera o relatório
```

O relatório sai no terminal em JSON. Cada linha traz as janelas abertas, as retomadas, as voltas ao robô, a cota, o excedente, o valor em centavos e o valor formatado em reais.

## Como a regra funciona

Uma **janela de conversa** abre quando o **paciente** escreve e a mensagem anterior dele, na mesma conversa, foi há mais de 24 horas, ou quando não existe mensagem anterior. Mensagens da clínica não abrem nem reiniciam janelas.

O fluxo do programa é:

1. Remove mensagens duplicadas (mesmo `id`).
2. Ordena todas as mensagens pelo horário, porque elas podem chegar fora de ordem.
3. Para cada mensagem do paciente, verifica se abre uma janela e registra o horário como a última mensagem dele.
4. Ao final, para cada clínica e mês, calcula a cota (`quotaPerProfessional × professionals`), o excedente (`máximo entre 0 e janelas − cota`) e o valor (`excedente × centavos por janela`).

O mês de cada janela é calculado no **fuso da clínica**, não no do computador.

**Atendimento humano** (`src/atendimento.ts`): o arquivo de entrada pode ter eventos de passagem de atendimento, como `{"type": "handoff", "id": "h1", "clinicId": "c1", "patientPhone": "+5511900000001", "to": "human", "sentAt": "2027-03-01T09:10:00-03:00"}`. Cada conversa começa com o robô. Esses eventos trocam quem atende a conversa, entre `"human"` e `"bot"`. Quando uma retomada acontece com a conversa em atendimento humano, a janela é contada em `voltasAoRobo` e a conversa volta para o robô.

## Decisões

- **Função pura:** a regra fica em `janelas.ts` e `atendimento.ts` e não depende de banco, internet nem do relógio do computador. Assim os testes rodam rápido e sempre dão o mesmo resultado para a mesma entrada.
- **Clínica desconhecida ou data inválida:** o programa para com erro. A alternativa seria ignorar a mensagem e seguir, mas a contagem daquela clínica sairia errada sem que ninguém percebesse, e a cobrança também. Parar obriga a corrigir o dado antes de gerar o relatório. A limitação é que o processo inteiro para, e não só a clínica afetada.
- **Meses sem janela não aparecem no relatório:** sem janela não há valor a cobrar.
- **Mês no fuso da clínica:** se usássemos UTC, uma janela aberta às 23h do dia 31 em São Paulo cairia em abril, e a clínica seria cobrada no mês errado.
- **Dinheiro em centavos inteiros:** em JavaScript, números decimais nem sempre são exatos (`0.1 + 0.2` dá `0.30000000000000004`). Centavos inteiros somam sem esse erro. A conversão para real acontece só na exibição, com `Intl.NumberFormat`.
- **Retomada de conversa:** uma janela é retomada quando o paciente volta depois de mais de 24h sem nenhuma mensagem na conversa, nem dele nem da clínica. A primeira janela da conversa nunca é retomada. O campo `retomadas` do relatório conta essas janelas, sem mudar o valor cobrado.
- **Atendimento humano separado:** a regra de volta ao robô fica em `src/atendimento.ts`, e `contarJanelas` continua funcionando sem eventos de handoff. O CLI usa `contarComAtendimento`, então o relatório sempre traz `voltasAoRobo`. Essa volta não muda o valor cobrado.
- **Handoff não é mensagem:** um evento de atendimento não reinicia as 24h. Só muda quem atende quando a conversa for retomada.

## Desempenho

Medido com o CLI em Windows, sem contar a geração dos dados. Essas medições foram feitas antes da inclusão do atendimento humano, e vale repeti-las depois da mudança:

| Mensagens | Tempo |
|---|---|
| 100 mil | 0,39 s |
| 1 milhão | 5,51 s |

Os dados são gerados de forma aleatória, então os números de janelas servem para medir desempenho, não para validar a regra. A correção é coberta pelos testes.

## O que ficou de fora

Os itens abaixo são bônus do enunciado. Não foram implementados nesta versão:

- **Streaming de arquivo:** só faz diferença com arquivos muito grandes. Hoje a lista inteira cabe na memória.
- **Versão incremental** (hard core): as mensagens chegam uma a uma e o contador é atualizado sem reprocessar o histórico. Hoje o cálculo é feito em lote, com o arquivo inteiro.
- **Troca de profissional no meio do mês:** exige escolher entre o maior número de profissionais e o do último dia. É uma decisão de negócio que precisa de justificativa.
