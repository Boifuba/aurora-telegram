import { Bot, InlineKeyboard } from 'grammy'
import {
  DELAY_MS,
  broadcastRodando,
  contarAtivos,
  contarOptOut,
  dispararParaTodos,
} from '../lib/broadcast.js'
import { comOptOut } from './avisos.js'

const ADMIN_USER_ID = parseInt(process.env.ADMIN_USER_ID ?? '0', 10)

// Broadcast aguardando confirmacao, chaveado pelo admin.
type Pendente = { fromChatId: number; messageId: number }
const pendentes = new Map<number, Pendente>()

export function registrarAvisar(bot: Bot) {
  // /avisar — admin responde a uma mensagem para enviá-la a todos os usuários.
  bot.command('avisar', async (ctx) => {
    if (ctx.chat.type !== 'private') return
    if (!ADMIN_USER_ID || ctx.from?.id !== ADMIN_USER_ID) return

    const alvo = ctx.message?.reply_to_message
    if (!alvo) {
      await ctx.reply('✍️ Responda à mensagem que quer enviar usando /avisar.')
      return
    }

    if (broadcastRodando()) {
      await ctx.reply('⏳ Já tem um disparo rodando. Espere ele terminar.')
      return
    }

    let total: number
    let foraDaLista: number
    try {
      total = await contarAtivos()
      foraDaLista = await contarOptOut()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'desconhecido'
      await ctx.reply(`❌ Erro ao contar usuários: ${msg}`)
      return
    }

    pendentes.set(ctx.from.id, { fromChatId: ctx.chat.id, messageId: alvo.message_id })

    const kb = new InlineKeyboard()
      .text('✅ Enviar', 'avisar_confirmar')
      .text('❌ Cancelar', 'avisar_cancelar')

    await ctx.reply(
      [
        `📣 Vou enviar a mensagem que você respondeu para *${total}* usuário(s).`,
        `🔕 Fora da lista por opção: *${foraDaLista}*`,
        `⏱ Tempo estimado: ~${Math.ceil((total * DELAY_MS) / 1000)}s`,
        '',
        '_Vai com o botão de sair dos avisos colado._',
        '',
        'Confirmar?',
      ].join('\n'),
      { parse_mode: 'Markdown', reply_markup: kb },
    )
  })

  bot.callbackQuery('avisar_cancelar', async (ctx) => {
    if (ctx.from?.id !== ADMIN_USER_ID) {
      await ctx.answerCallbackQuery()
      return
    }
    pendentes.delete(ctx.from.id)
    await ctx.answerCallbackQuery()
    await ctx.editMessageText('❌ Envio cancelado.')
  })

  bot.callbackQuery('avisar_confirmar', async (ctx) => {
    if (ctx.from?.id !== ADMIN_USER_ID) {
      await ctx.answerCallbackQuery()
      return
    }

    const pend = pendentes.get(ctx.from.id)
    if (!pend) {
      await ctx.answerCallbackQuery({ text: 'Nada para enviar.' })
      return
    }
    pendentes.delete(ctx.from.id)
    await ctx.answerCallbackQuery()
    const total = await contarAtivos().catch(() => 0)
    await ctx.editMessageText(`🚀 Enviando... 0/${total}`)

    // Toda mensagem de broadcast leva a saída fácil: sair da lista custa uma
    // linha, bloquear o bot custa a pessoa inteira (e a reputação no Telegram).
    const teclado = comOptOut()

    // Roda em segundo plano, sem await: o polling do grammY processa uma
    // atualização por vez, e esperar o disparo aqui travaria o bot pra todo mundo
    // durante minutos (inclusive o botão de sair dos avisos).
    void (async () => {
    try {
      const r = await dispararParaTodos(
        (userId) =>
          bot.api.copyMessage(userId, pend.fromChatId, pend.messageId, {
            reply_markup: teclado,
          }),
        async (feitos) => {
          try {
            await ctx.editMessageText(`🚀 Enviando... ${feitos}/${total}`)
          } catch {
            // Editar é só cosmético; se falhar, o envio continua.
          }
        },
      )

      await ctx.reply(
        [
          '✅ *Broadcast concluído*',
          '',
          `📨 Enviados: *${r.enviados}*`,
          `🚫 Bloquearam o bot: *${r.bloqueados}*`,
          `❌ Falhas: *${r.falhas}*`,
        ].join('\n'),
        { parse_mode: 'Markdown' },
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'desconhecido'
      await ctx.reply(`❌ Erro no disparo: ${msg}`).catch(() => {})
    }
    })()
  })
}
