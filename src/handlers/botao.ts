import { Bot, InlineKeyboard } from 'grammy'
import { BOT_USERNAME } from './start.js'

const ADMIN_USER_ID = parseInt(process.env.ADMIN_USER_ID ?? '0', 10)
const CANAL_ID = process.env.CANAL_ID ?? ''

// Extrai pares [texto](link) do argumento do comando.
// Ex.: /botao [Ver oferta](https://exemplo.com) [Outro](https://x.com)
function parseBotoes(texto: string): Array<{ label: string; url: string }> {
  const encontrados: Array<{ label: string; url: string }> = []
  const re = /\[([^\]]+)\]\(\s*(\S+?)\s*\)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(texto)) !== null) {
    const label = m[1].trim()
    const url = m[2].trim()
    if (label && /^(https?:\/\/|tg:\/\/)/i.test(url)) encontrados.push({ label, url })
  }
  return encontrados
}

export function registrarBotao(bot: Bot) {
  // /botao — admin responde a uma mensagem no privado para publicá-la no canal.
  // Sem argumentos: botões padrão "Ler no Telegram" (/start) e "Ler no Site".
  // Com [texto](link): usa somente os botões informados.
  bot.command('botao', async (ctx) => {
    if (ctx.chat.type !== 'private') return
    if (!ADMIN_USER_ID || ctx.from?.id !== ADMIN_USER_ID) return

    if (!CANAL_ID) {
      await ctx.reply('⚙️ Defina CANAL_ID no .env para usar esse comando.')
      return
    }

    const alvo = ctx.message?.reply_to_message
    if (!alvo) {
      await ctx.reply('✍️ Responda à mensagem que quer publicar usando /botao.')
      return
    }

    const args = (ctx.match ?? '').toString().trim()
    const custom = parseBotoes(args)

    if (args && custom.length === 0) {
      await ctx.reply('⚠️ Formato inválido. Use: /botao [Texto do botão](https://link.com)')
      return
    }

    const kb = new InlineKeyboard()
    if (custom.length > 0) {
      for (const b of custom) kb.url(b.label, b.url).row()
    } else {
      kb.url('📖 Ler no Telegram', `https://t.me/${BOT_USERNAME}?start=inicio`)
        .url('🌐 Ler no Site', 'https://www.princesadevassa.com.br')
    }

    try {
      await ctx.api.copyMessage(CANAL_ID, ctx.chat.id, alvo.message_id, { reply_markup: kb })
      await ctx.reply('✅ Publicado no canal!')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'desconhecido'
      await ctx.reply(`❌ Erro ao publicar: ${msg}`)
    }
  })
}
