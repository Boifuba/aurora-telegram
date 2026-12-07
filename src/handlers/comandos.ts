import { Bot } from 'grammy'
import { autorizado } from '../lib/auth.js'

export function registrarComandos(bot: Bot) {
  // /comandos — lista os comandos do bot com explicação (só no privado)
  bot.command('comandos', async (ctx) => {
    if (ctx.chat.type !== 'private') return
    if (!autorizado(ctx)) return

    const msg = [
      '🛠 *Comandos disponíveis*',
      '',
      '📖 */start* — abre o menu de leitura (é o que as leitoras usam).',
      '🗂 */comandos* — mostra esta lista.',
      '',
      '*Painel e dados*',
      '📊 */painel* — números gerais: membros do canal, usuários do bot, leitores e total de leituras.',
      '',
      '*Publicar no canal*',
      '🗣 */falar <texto>* — publica a mensagem no canal em nome do bot (Markdown suportado).',
      '🎲 */sugerir* — publica um conto aleatório no canal. Com texto (*/sugerir <título>*) busca um conto específico pra escolher e publicar.',
      '💬 */grupo* — publica no canal o convite para o grupo, com botão do link.',
      '🆕 */novidade* — lista os 5 últimos contos publicados; escolha um e o bot mostra um preview, depois publica no canal.',
      '',
      '*Mensagem no privado de todos*',
      '🔕 */avisos* — comando dos leitores: liga/desliga os avisos no privado. Todo broadcast já vai com o botão "Não desejo receber mais", que só desliga o aviso — a pessoa continua com o bot normal.',
      '📣 */avisar* — responda a uma mensagem com este comando para enviá-la no privado de todos os usuários (com confirmação antes de disparar). _Só o admin._',
    ].join('\n')

    await ctx.reply(msg, { parse_mode: 'Markdown' })
  })
}
