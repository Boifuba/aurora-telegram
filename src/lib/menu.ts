import { Bot } from 'grammy'

const ADMIN_USER_ID = parseInt(process.env.ADMIN_USER_ID ?? '0', 10)

// @rafaella16s2 — mesmo acesso de staff que os handlers já liberam
// (comandos.ts, painel.ts, divulgacao.ts, grupo.ts), mas sem /falar, /botao e /avisar.
const STAFF_USER_ID = 7418132208

// Comandos que aparecem no botão de menu para todo mundo
const COMANDOS_PUBLICOS = [
  { command: 'start', description: 'Abrir o menu de leitura' },
  { command: 'avisos', description: 'Ligar ou desligar avisos no privado' },
]

// Comandos que a staff (@rafaella16s2) vê no botão de menu
const COMANDOS_STAFF = [
  { command: 'novidade', description: 'Anunciar conto novo' },
  { command: 'start', description: 'Abrir o menu de leitura' },
  { command: 'avisos', description: 'Ligar ou desligar avisos no privado' },
  { command: 'comandos', description: 'Lista de comandos com explicação' },
  { command: 'painel', description: 'Números gerais do bot e do canal' },
  { command: 'sugerir', description: 'Publicar sugestão de conto no canal' },
  { command: 'grupo', description: 'Publicar convite do grupo no canal' },
]

// Comandos que só o admin (dono) vê no botão de menu
const COMANDOS_ADMIN = [
  ...COMANDOS_STAFF,
  { command: 'falar', description: 'Publicar mensagem no canal (sem botão)' },
  { command: 'botao', description: 'Publicar no canal com botão' },
  { command: 'avisar', description: 'Mandar aviso no privado dos usuários' },
]

// Define a lista que o Telegram mostra no botão "Menu" do chat.
// É config de perfil do bot: basta chamar uma vez por boot.
export async function configurarMenu(bot: Bot) {
  try {
    await bot.api.setMyCommands(COMANDOS_PUBLICOS, {
      scope: { type: 'all_private_chats' },
    })

    if (ADMIN_USER_ID) {
      await bot.api.setMyCommands(COMANDOS_ADMIN, {
        scope: { type: 'chat', chat_id: ADMIN_USER_ID },
      })
    }

    await bot.api.setMyCommands(COMANDOS_STAFF, {
      scope: { type: 'chat', chat_id: STAFF_USER_ID },
    })
  } catch (err) {
    console.error('Erro ao configurar menu de comandos:', err)
  }
}
