# aurora-telegram

Bot de Telegram da **Princesa Devassa** (`@princesadevassabot`): entrega os contos do site pelo Telegram, divulga histórias no canal, dá boas-vindas no grupo e oferece painel e broadcast para a administração.

O conteúdo vem do mesmo banco Supabase usado pelo site ([princesadevassa.com.br](https://www.princesadevassa.com.br)) — o bot só lê a árvore de conteúdo e grava métricas de leitura e a lista de usuários.

## O que o bot faz

### Para as leitoras (no privado)

- **`/start`** — abre o menu principal com as categorias (raízes da árvore de conteúdo) e o botão "🎲 Surpreenda-me".
- **Navegação** — botões inline percorrem a árvore: pastas abrem submenus, folhas abrem a leitura.
- **Leitura paginada** — contos longos são divididos em partes com botões ⬅️/➡️; na última página aparece "Continuar" para o próximo conto da mesma série.
- **Surpreenda-me** — sorteia um conto aleatório.
- **Deep links** — `/start ler_<id>` (usado nos posts do canal) abre a história direto.
- **Boas-vindas** — quem entra no grupo recebe DM com botões para ler no bot, no site ou entrar no grupo (só chega a quem já iniciou o bot).

### Para a administração (no privado; liberado ao `ADMIN_USER_ID` e usernames na allowlist)

- **`/comandos`** — lista todos os comandos com explicação.
- **`/painel`** — números: membros do canal, usuários do bot, leitores e leituras por dia/semana/mês/total.
- **`/falar <texto>`** — publica a mensagem no canal em nome do bot (Markdown suportado).
- **`/sugerir [título]`** — publica um conto no canal (aleatório, ou busca por título para escolher). Também roda **automaticamente todo dia às 20h** (horário de São Paulo).
- **`/grupo`** — publica no canal o convite para o grupo, com botão do link (e apaga o repasse automático do post que cai no grupo de discussão).
- **`/botao [texto](link)`** — responda a uma mensagem para publicá-la no canal com botões. Sem argumento usa os padrões "Ler no Telegram" / "Ler no Site"; com um ou mais `[texto](link)` usa somente os botões informados (só admin).
- **`/avisar`** — responda a uma mensagem para enviá-la no privado de **todos** os usuários registrados, com confirmação antes do disparo e throttle para respeitar o limite do Telegram (só admin).

## Arquitetura

- **Runtime:** Node.js ≥ 22, TypeScript (ESM), [grammY](https://grammy.dev) em modo **polling** (o webhook é removido no boot).
- **Banco:** Supabase (Postgres) via `@supabase/supabase-js`.

```
src/
├── bot.ts                # bootstrap: middleware de registro de usuário + handlers
├── lib/
│   ├── supabase.ts       # cliente Supabase
│   ├── nodes.ts          # índice da árvore de conteúdo (cache de 5 min)
│   ├── paginator.ts      # divide o texto do conto em páginas
│   ├── leituras.ts       # registra aberturas de conto (fire-and-forget)
│   └── usuarios.ts       # registra usuários que falam com o bot
└── handlers/
    ├── start.ts          # /start, menu principal, deep links
    ├── navegar.ts        # navegação pela árvore (callback nav:)
    ├── leitura.ts        # exibição paginada (callback ler:)
    ├── surpresa.ts       # conto aleatório
    ├── boasvindas.ts     # saudação a novos membros do grupo
    ├── canal.ts          # /falar
    ├── divulgacao.ts     # /sugerir + post automático diário às 20h
    ├── grupo.ts          # /grupo (convite no canal)
    ├── botao.ts          # /botao (repost com botões)
    ├── comandos.ts       # /comandos
    ├── painel.ts         # /painel (métricas)
    └── avisar.ts         # /avisar (broadcast)
```

### Modelo de conteúdo

A tabela `nodes` (compartilhada com o site) é uma árvore auto-referenciada:

- Campos i18n (`title`, `description`, `content`) são JSONB `{ pt, en }` — o bot usa `pt`.
- Um nó **com filhos** é uma pasta (submenu); um nó **sem filhos** é um conto (leitura).
- O índice da árvore fica em cache por 5 minutos; o `content` só é buscado ao abrir um conto.
- A RLS do Supabase já esconde rascunhos (`is_draft`) e ocultos (`is_hidden`).

### Tabelas próprias do bot (`sql/`)

| Tabela | Uso |
|---|---|
| `usuarios` | Todo usuário que fala com o bot no privado; é a lista do `/avisar`. `ativo=false` quando bloqueia o bot. |
| `leituras` | Eventos de abertura de conto, com origem (`bot` ou `canal`); alimenta o `/painel`. |

Rode os arquivos de `sql/` no SQL Editor do Supabase ao criar o ambiente.

## Configuração

Copie `.env.example` para `.env`:

| Variável | Descrição |
|---|---|
| `BOT_TOKEN` | Token do bot (BotFather). |
| `SUPABASE_URL` | URL do projeto Supabase. |
| `SUPABASE_SERVICE_KEY` | Chave **secret/service_role** (`sb_secret...`) — as tabelas têm RLS; a chave publishable não funciona. |
| `ADMIN_USER_ID` | User id do Telegram do admin (o `/falar` sem config mostra o seu). |
| `CANAL_ID` | `@nomedocanal` ou id numérico `-100...`. O bot precisa ser **admin do canal** com permissão de postar. |
| `WEBHOOK_URL` / `PORT` | Não usados no modo polling atual; reservados. |

## Rodando

```bash
npm install
npm run dev     # desenvolvimento (tsx watch)
npm run build   # compila para dist/
npm start       # produção (node dist/bot.js)
```

⚠️ O Telegram só permite **uma instância em polling por token** — não rode local e no VPS ao mesmo tempo.

## Deploy (VPS)

O bot roda no VPS sob **PM2** (`ecosystem.config.cjs`, app `aurora-telegram`). Para publicar uma mudança:

```bash
# no VPS
cd ~/aurora-telegram
git pull
npm install          # se as dependências mudaram
npm run build
pm2 restart aurora-telegram
```
