import { Bot, InlineKeyboard } from 'grammy'

const ADMIN_USER_ID = parseInt(process.env.ADMIN_USER_ID ?? '0', 10)
const CANAL_ID = process.env.CANAL_ID ?? ''
const GRUPO_URL = 'https://t.me/PrincesinhaDevassa'

// Liberado para o dono (ADMIN_USER_ID) e a @rafaella16s2.
const USERNAMES_LIBERADOS = ['rafaella16s2']

function autorizado(ctx: any): boolean {
  const id = ctx.from?.id
  const username = (ctx.from?.username ?? '').toLowerCase()
  if (ADMIN_USER_ID && id === ADMIN_USER_ID) return true
  return USERNAMES_LIBERADOS.includes(username)
}

// Posts do canal que o Telegram repassa automaticamente ao grupo de discussão
// e que devem ser apagados por lá (o convite não faz sentido pra quem já está no grupo).
// Guarda o message_id do post no canal, com validade curta — o repasse chega em segundos.
const apagarNoGrupo = new Map<number, number>()
const APAGAR_TTL_MS = 5 * 60 * 1000

function marcarParaApagar(messageId: number) {
  const agora = Date.now()
  for (const [id, t] of apagarNoGrupo) {
    if (agora - t > APAGAR_TTL_MS) apagarNoGrupo.delete(id)
  }
  apagarNoGrupo.set(messageId, agora)
}

export function registrarGrupo(bot: Bot) {
  // /grupo — publica no canal um convite para o grupo, com botão do link.
  bot.command('grupo', async (ctx) => {
    if (ctx.chat.type !== 'private') return
    if (!autorizado(ctx)) return

    if (!CANAL_ID) {
      await ctx.reply('⚙️ Defina CANAL_ID no .env para publicar no canal.')
      return
    }

    const texto =
      '💬 Quer bater papo com a Princesa Devassa e com seus amigos? ' +
      'Se junte a gente, vai ser muito legal!'

    const kb = new InlineKeyboard().url('💬 Entrar no grupo', GRUPO_URL)

    try {
      const enviada = await ctx.api.sendMessage(CANAL_ID, texto, { reply_markup: kb })
      marcarParaApagar(enviada.message_id)
      await ctx.reply('✅ Convite do grupo publicado no canal!')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'desconhecido'
      await ctx.reply(`❌ Erro ao publicar: ${msg}`)
    }
  })

  // Apaga no grupo de discussão o repasse automático do convite.
  // O Telegram sempre encaminha posts do canal pro grupo vinculado; aqui o bot
  // (admin do grupo) remove só o convite, pra não confundir quem já está lá.
  bot.on('message:is_automatic_forward', async (ctx) => {
    const origem = ctx.msg.forward_origin
    if (origem?.type !== 'channel') return
    if (!apagarNoGrupo.has(origem.message_id)) return

    apagarNoGrupo.delete(origem.message_id)
    try {
      await ctx.deleteMessage()
      console.log('[grupo] repasse do convite apagado no grupo')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'desconhecido'
      console.error('[grupo] não consegui apagar o repasse no grupo:', msg)
    }
  })
}
