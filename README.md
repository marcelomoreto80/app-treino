# App de treino pessoal

Treino, alimentação, água e evolução do corpo num app só, feito para o celular (Android) e para funcionar offline.

## Como rodar no computador

Precisa do Node.js 20 ou mais novo.

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm test         # roda os testes (Vitest)
npm run build    # gera a versão final na pasta dist/
```

Para ver no celular enquanto desenvolve, com o celular no mesmo Wi-Fi:

```bash
npm run dev -- --host
```

e abra no Chrome do celular o endereço "Network" que aparece no terminal.

## Instalar no celular

O app é um PWA: depois de publicado num endereço com HTTPS, ele instala na tela inicial e abre sem internet.

1. Gere a versão final com `npm run build`. A pasta `dist/` é o site completo, e funciona em qualquer endereço (os caminhos são relativos).
2. Publique a pasta `dist/` num serviço de sites estáticos com HTTPS, como GitHub Pages, Netlify ou Cloudflare Pages.
3. No Chrome do Android, abra o endereço e toque em Mais › "Instalar o app" (ou no menu ⋮ › "Instalar app").

O app guarda os seus arquivos no celular (service worker), então abre e registra tudo sem internet. Quando você publica uma versão nova, ela entra na próxima vez que o app abrir com internet.

Atenção: os dados ficam no navegador de cada endereço. Se mudar o endereço do app, faça um backup antes e restaure no endereço novo.

## Onde ficam os dados

Tudo fica no próprio celular, no IndexedDB do navegador. O app pede ao Chrome para não apagar esses dados quando faltar espaço.

## Backup

Em Mais › Backup e exportação:

- **Baixar backup completo:** um arquivo `treino-backup-aaaa-mm-dd.json` com tudo, inclusive as fotos. Guarde uma cópia fora do celular (Google Drive, por exemplo). O botão "Enviar backup para o Drive ou outro app" abre o compartilhamento do Android.
- **Restaurar de um backup:** escolha o arquivo, confira o resumo e toque em "Restaurar agora". Isto troca todos os dados do celular pelos do backup.
- **Planilhas (CSV):** treinos (uma linha por série), peso e medidas, com ponto e vírgula e vírgula decimal, para abrir no Excel ou no Google Planilhas.

A tela Hoje lembra de fazer backup quando passam 14 dias sem um.

## Estrutura

- `src/db/tipos.ts`: modelo de dados. O dia é a unidade central; todo registro tem `data` (aaaa-mm-dd) e `em` (horário).
- `src/db/db.ts`: banco local (Dexie) com todas as tabelas do app.
- `src/domain/`: regras sem tela, todas testadas
  - `datas.ts`: datas, feriados nacionais e o que está planejado para cada dia
  - `metas.ts`: metas sugeridas (1,6 g/kg de proteína, 35 ml/kg de água, +500 ml em dia de treino)
  - `seed.ts`: plano inicial (Full Body A/B/C, duas esteiras) e alternativas de exercícios
  - `limitacoes.ts`: aviso de exercício que pode incomodar joelho ou coluna
  - `onboarding.ts`: primeiro acesso
  - `sessao.ts`: séries pré-preenchidas, progresso, recordes e cronômetros (sempre calculados pelo relógio, então continuam certos com a tela bloqueada)
  - `acoesSessao.ts`: iniciar, marcar série, trocar, pular, esteira e encerrar treino
  - `conquistas.ts`: medalhas, semanas completas seguidas e frase do dia
  - `backup.ts` e `csv.ts`: backup completo em JSON (com fotos), restauração e planilhas
  - `plano.ts`: edição do plano (validação, ordem, exercício novo)
  - `lembretes.ts`: lembretes de treino e água para o Google Agenda (links e arquivo .ics) e aviso de água no app
- `src/ui/`: telas e componentes

## Lembretes no Android

O Chrome do Android não consegue tocar um aviso com o app fechado sem um servidor de notificações. Por isso, em Mais › Lembretes, o app monta os lembretes de treino e de água para o Google Agenda, que avisa mesmo com o celular bloqueado:

- cada botão abre o Google Agenda com o evento pronto e repetindo; ao salvar, deixe a notificação em "no horário do evento";
- o arquivo .ics coloca todos de uma vez (importe pelo computador em Google Agenda › Configurações › Importar). Os feriados ficam de fora do lembrete de treino.

Com o app aberto, a tela Hoje avisa quando você passa do intervalo sem beber água.

## Fases

1. ✅ Estrutura, modelo de dados, onboarding, plano inicial e metas por tipo de dia
2. ✅ Treino em andamento (musculação e esteira guiada) com cronômetros
3. ✅ Água, alimentação, botão + e pós-treino
4. ✅ Status do dia, calendário colorido, dashboard e linha do tempo
5. ✅ Evolução corporal (peso, medidas, bioimpedância, fotos)
6. ✅ Progressão de 8 semanas, recordes, histórico e correlações
7. ✅ Gamificação e lembretes
8. ✅ Backup, instalação no celular e acabamento visual
