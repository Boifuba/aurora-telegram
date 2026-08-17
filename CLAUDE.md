# aurora-telegram

Bot Telegram (grammY + TypeScript) rodando em VPS sob PM2.

## Deploy — NÃO é via git

**Atalho: dar duplo clique em `deploy.cmd` na raiz do projeto.** Ele faz tudo
(tsc → tar → scp → build → restart → logs). O resto desta seção é o que ele executa.

O VPS **não faz `git pull`**. O código sobe por **tar + scp**, e depois build + restart do PM2.

- Host: `ubuntu@168.75.80.21`
- Chave: `~/.ssh/feminive_vps.pem`
- Diretório remoto: `~/aurora-telegram`
- App PM2: `aurora-telegram`

Procedimento completo (rodar a partir da raiz do projeto, `D:\aurora-telegram`):

```bash
tar -czf /tmp/aurora-telegram.tar.gz \
  --exclude=node_modules --exclude=dist --exclude=.git --exclude=.env \
  src package.json package-lock.json tsconfig.json ecosystem.config.cjs

scp -i ~/.ssh/feminive_vps.pem /tmp/aurora-telegram.tar.gz \
  ubuntu@168.75.80.21:~/aurora-telegram.tar.gz

ssh -i ~/.ssh/feminive_vps.pem ubuntu@168.75.80.21 \
  'set -e; tar -xzf ~/aurora-telegram.tar.gz -C ~/aurora-telegram && cd ~/aurora-telegram && npm run build && pm2 restart aurora-telegram && sleep 3 && pm2 logs aurora-telegram --lines 15 --nostream'
```

Rodar `npm install` no VPS **só** quando as dependências mudarem.

O `.env` **não** vai no tar — ele vive só no VPS. Se uma variável nova for
adicionada, editar o `.env` remoto manualmente e usar
`pm2 restart aurora-telegram --update-env`.

Logs: `ssh -i ~/.ssh/feminive_vps.pem ubuntu@168.75.80.21 'pm2 logs aurora-telegram --lines 50 --nostream'`

### Onde o deploy funciona

Só em ambiente com acesso à rede do VPS e à chave em `~/.ssh` (ex.: Claude Code
na máquina do Cefas). O sandbox do Cowork **não tem rede nenhuma** — nem DNS —
então lá o deploy é impossível; o máximo é preparar o código e entregar os
comandos prontos.

## Regras do projeto

- Uma única instância em polling por token. Nunca rodar local e VPS ao mesmo tempo.
- Sempre validar com `npx tsc --noEmit` antes de subir.
- Comandos ficam em `src/handlers/`, registrados em `src/bot.ts`.

## Comandos locais

```bash
npm run dev     # desenvolvimento
npm run build   # compila para dist/
npm start       # produção (node dist/bot.js)
```
