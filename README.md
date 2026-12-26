# Contador de janelas de conversa

Desafio da vaga de Software Engineer Intern (Analu). Conta as janelas de conversa de cada clínica por mês e calcula o excedente da cota, em centavos e em reais.

## Como rodar

Pré-requisito: [Bun](https://bun.sh).

```bash
bun install
bun test                                              # roda os testes
bun run gerar-dados 1000000                           # gera dados fictícios (dados/)
bun run relatorio dados/mensagens.json dados/clinicas.json   # gera o relatório
```

O relatório sai no terminal em JSON. Cada linha traz as janelas abertas, a cota, o excedente, o valor em centavos e o valor formatado em reais.

## Como a regra funciona

Uma **janela de conversa** abre quando o **paciente** escreve e a mensagem anterior dele, na mesma conversa, foi há mais de 24 horas, ou quando não existe mensagem anterior. Mensagens da clínica não abrem nem reiniciam janelas.

O fluxo do programa é:

1. Remove mensagens duplicadas (mesmo `id`).
2. Ordena todas as mensagens pelo horário, porque elas podem chegar fora de ordem.
3. Para cada mensagem do paciente, verifica se abre uma janela e registra o horário como a última mensagem dele.
4. Ao final, para cada clínica e mês, calcula a cota (`quotaPerProfessional × professionals`), o excedente (`máximo entre 0 e janelas − cota`) e o valor (`excedente × centavos por janela`).

O mês de cada janela é calculado no **fuso da clínica**, não no do computador.

## Decisões

- **Função pura:** a regra fica em `janelas.ts` e não depende de banco, internet nem do relógio do computador. Assim os testes rodam rápido e sempre dão o mesmo resultado para a mesma entrada.
- **Clínica desconhecida ou data inválida:** o programa para com erro. A alternativa seria ignorar a mensagem e seguir, mas a contagem daquela clínica sairia errada sem que ninguém percebesse, e a cobrança também. Parar obriga a corrigir o dado antes de gerar o relatório. A limitação é que o processo inteiro para, e não só a clínica afetada.
- **Meses sem janela não aparecem no relatório:** sem janela não há valor a cobrar.
- **Mês no fuso da clínica:** se usássemos UTC, uma janela aberta às 23h do dia 31 em São Paulo cairia em abril, e a clínica seria cobrada no mês errado.
- **Dinheiro em centavos inteiros:** em JavaScript, números decimais nem sempre são exatos (`0.1 + 0.2` dá `0.30000000000000004`). Centavos inteiros somam sem esse erro. A conversão para real acontece só na exibição, com `Intl.NumberFormat`.

## Desempenho

Medido com o CLI em Windows, sem contar a geração dos dados:

| Mensagens | Tempo |
|---|---|
| 100 mil | 0,16 s |
| 1 milhão | 2,23 s |

Os dados são gerados de forma aleatória, então os números de janelas servem para medir desempenho, não para validar a regra. A correção é coberta pelos testes.

## O que ficou de fora

Os itens abaixo são bônus do enunciado. Não foram implementados nesta versão:

- **Retomada de conversa:** exige regras extras sobre quando a conversa recomeça e quando volta para o robô. Fica para depois, porque a regra base precisa estar certa antes.
- **Streaming de arquivo:** só faz diferença com arquivos muito grandes. Hoje a lista inteira cabe na memória.
- **Versão incremental** (hard core): as mensagens chegam uma a uma e o contador é atualizado sem reprocessar o histórico. Hoje o cálculo é feito em lote, com o arquivo inteiro.
- **Troca de profissional no meio do mês:** exige escolher entre o maior número de profissionais e o do último dia. É uma decisão de negócio que precisa de justificativa.