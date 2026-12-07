import 'dotenv/config'
import { Bot } from 'grammy'
import { registrarStart, enviarMenuPrincipal } from './handlers/start.js'
import { registrarNavegar } from './handlers/navegar.js'
import { registrarLeitura } from './handlers/leitura.js'
import { registrarSurpresa } from './handlers/surpresa.js'
import { registrarBoasVindas } from './handlers/boasvindas.js'
import { registrarCanal } from './handlers/canal.js'
import { registrarDivulgacao } from './handlers/divulgacao.js'
import { registrarComandos } from './handlers/comandos.js'
import { registrarPainel } from './handlers/painel.js'
import { registrarAvisar } from './handlers/avisar.js'
import { registrarAvisos } from './handlers/avisos.js'
import { registrarNovidade } from './handlers/novidade.js'
import { registrarGrupo } from './handlers/grupo.js'
import { registrarBotao } from './handlers/botao.js'
import { registrarUsuario } from './lib/usuarios.js'
import { configurarMenu } from './lib/menu.js'

const bot = new Bot(process.env.BOT_TOKEN!)

// Clique duplo num botão tenta editar a mensagem para o mesmo conteúdo e o
// Telegram responde 400 "message is not modified". Não é erro de verdade:
// engole aqui para não poluir o log nem derrubar o handler.
bot.api.config.use(async (prev, method, payload, signal) => {
  const res = await prev(method, payload, signal)
  if (!res.ok && res.description?.includes('message is not modified')) {
    return { ok: true, result: true as any }
  }
  return res
})

// Registra todo usuário que fala com o bot no privado (lista do broadcast).
// Precisa vir antes dos handlers para capturar qualquer mensagem.
bot.use(async (ctx, next) => {
  if (ctx.chat?.type === 'private' && ctx.from) {
    registrarUsuario(ctx.from.id, ctx.from.username, ctx.from.first_name)
  }
  await next()
})

// Handlers
registrarStart(bot)
registrarNavegar(bot)
registrarLeitura(bot)
registrarSurpresa(bot)
registrarBoasVindas(bot)
registrarCanal(bot)
registrarDivulgacao(bot)
registrarComandos(bot)
registrarPainel(bot)
registrarAvisar(bot)
registrarAvisos(bot)
registrarNovidade(bot)
registrarGrupo(bot)
registrarBotao(bot)

configurarMenu(bot)

// Botão de início (volta ao menu principal — reenvia os dois sets)
bot.callbackQuery('inicio', async (ctx) => {
  await ctx.answerCallbackQuery()
  await ctx.deleteMessage().catch(() => {})
  await enviarMenuPrincipal(ctx)
})

bot.catch((err) => {
  console.error('Erro no bot:', err)
})

// Garante que não há webhook registrado (webhook e polling são mutuamente exclusivos)
await bot.api.deleteWebhook()
bot.start({ allowed_updates: ['message', 'callback_query', 'chat_member'] })
console.log('Bot rodando em modo polling')
