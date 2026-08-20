import { Bot, GrammyError, InlineKeyboard } from 'grammy'
import { getFolhasPublicadas, getNo, type NodeMeta } from '../lib/nodes.js'
import { BOT_USERNAME } from './start.js'
import { comOptOut } from './avisos.js'
import {
  DELAY_MS,
  broadcastRodando,
  contarAtivos,
  contarOptOut,
  dispararParaTodos,
} from '../lib/broadcast.js'

const ADMIN_USER_ID = parseInt(process.env.ADMIN_USER_ID ?? '0', 10)
const CANAL_ID = process.env.CANAL_ID ?? ''
const QUANTIDADE = 5
// Preview velho não dispara: evita anunciar por engano ao rolar a conversa
// para cima e esbarrar no botão de ontem.
const VALIDADE_S = 10 * 60

// Liberado para o dono (ADMIN_USER_ID) e a @rafaella16s2 — mesmo critério do
// /sugerir, valendo para os dois destinos (canal e privado).
const USERNAMES_LIBERADOS = ['rafaella16s2']

function autorizado(ctx: any): boolean {
  const id = ctx.from?.id
  const username = (ctx.from?.username ?? '').toLowerCase()
  if (ADMIN_USER_ID && id === ADMIN_USER_ID) return true
  return USERNAMES_LIBERADOS.includes(username)
}

const truncar = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

// As folhas mais recentes primeiro. Nó sem published_date vai para o fim — não
// dá para afirmar que é novidade.
async function ultimosEpisodios(): Promise<NodeMeta[]> {
  const folhas = await getFolhasPublicadas()
  return [...folhas]
    .sort((a, b) => (b.publishedDate ?? '').localeCompare(a.publishedDate ?? ''))
    .slice(0, QUANTIDADE)
}

// O nome da coletânea é o título do nó-pai (o container).
async function nomeDoPai(no: NodeMeta): Promise<string | undefined> {
  if (!no.parentId) return undefined
  const pai = await getNo(no.parentId)
  return pai?.title || undefined
}

// Imagem do próprio nó; se não tiver, a da coletânea a que ele pertence.
async function imagemDoNo(no: NodeMeta): Promise<string | undefined> {
  if (no.imageUrl) return no.imageUrl
  if (!no.parentId) return undefined
  const pai = await getNo(no.parentId)
  return pai?.imageUrl ?? undefined
}

function botaoLer(id: string, texto: string): InlineKeyboard {
  return new InlineKeyboard().url(texto, `https://t.me/${BOT_USERNAME}?start=ler_${id}`)
}

// Texto do canal: falando com a sala inteira.
async function textoDoCanal(no: NodeMeta): Promise<string> {
  const pai = await nomeDoPai(no)
  const teaser = no.description?.trim()
  const chamada = pai
    ? `📢 *Pessoal, tem conto novo em ${pai}!*`
    : '📢 *Pessoal, tem conto novo!*'

  return (
    `${chamada}\n\n*${no.title}*` +
    (teaser ? `\n\n_${teaser}_` : '') +
    '\n\nClique abaixo para ler 👇'
  )
}

// Texto do privado: falando com uma pessoa só.
async function textoDoPrivado(no: NodeMeta): Promise<string> {
  const pai = await nomeDoPai(no)
  const teaser = no.description?.trim()
  const chamada = pai
    ? `Oi! 💕 Tem conto novo em *${pai}*`
    : 'Oi! 💕 Tem conto novo para você'

  return `${chamada}\n\n*${no.title}*` + (teaser ? `\n\n_${teaser}_` : '')
}

// O id do episódio viaja no próprio botão, não na memória do processo: assim um
// deploy ou uma queda no meio do caminho não faz perder a escolha.
function idDoCallback(data: string, prefixo: string): string {
  return data.slice(prefixo.length)
}

// A idade do preview vem da própria mensagem, então também sobrevive a restart.
function previewExpirado(dataMensagem?: number): boolean {
  if (!dataMensagem) return false
  return Date.now() / 1000 - dataMensagem > VALIDADE_S
}

async function publicarNoCanal(bot: Bot, no: NodeMeta) {
  const texto = await textoDoCanal(no)
  const kb = botaoLer(no.id, '📖 Clique para ler')
  const imagem = await imagemDoNo(no)

  if (imagem) {
    try {
      await bot.api.sendPhoto(CANAL_ID, imagem, {
        caption: texto,
        parse_mode: 'Markdown',
        reply_markup: kb,
      })
      return
    } catch {
      // URL inacessível ou Markdown quebrado — tenta sem formatação.
      try {
        await bot.api.sendPhoto(CANAL_ID, imagem, {
          caption: texto.replace(/[*_]/g, ''),
          reply_markup: kb,
        })
        return
      } catch {
        // Cai no texto puro abaixo.
      }
    }
  }

  try {
    await bot.api.sendMessage(CANAL_ID, texto, { parse_mode: 'Markdown', reply_markup: kb })
  } catch {
    await bot.api.sendMessage(CANAL_ID, texto.replace(/[*_]/g, ''), { reply_markup: kb })
  }
}

export function registrarNovidade(bot: Bot) {
  // /novidade — lista os últimos episódios publicados. Escolhe um e decide o
  // destino: canal (rotina, custo zero) ou privado dos leitores (caro, use pouco).
  bot.command('novidade', async (ctx) => {
    if (ctx.chat.type !== 'private') return
    if (!autorizado(ctx)) return

    if (!CANAL_ID) {
      await ctx.reply('⚙️ Defina CANAL_ID no .env para anunciar no canal.')
      return
    }

    try {
      const folhas = await ultimosEpisodios()
      if (!folhas.length) {
        await ctx.reply('❌ Nenhum conto publicado encontrado.')
        return
      }

      const kb = new InlineKeyboard()
      for (const no of folhas) {
        const pai = await nomeDoPai(no)
        kb.text(truncar(pai ? `${pai} — ${no.title}` : no.title, 60), `nov_sel_${no.id}`).row()
      }

      await ctx.reply(
        `🆕 *Últimos ${folhas.length} contos publicados*\n\nQual você quer anunciar?`,
        { parse_mode: 'Markdown', reply_markup: kb },
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'desconhecido'
      await ctx.reply(`❌ Erro: ${msg}`)
    }
  })

  // Escolheu o episódio: mostra o preview exato do privado e pergunta o destino.
  bot.callbackQuery(/^nov_sel_(.+)$/, async (ctx) => {
    if (!autorizado(ctx)) return

    try {
      const no = await getNo(ctx.match[1])
      if (!no) {
        await ctx.answerCallbackQuery('❌ Conto não encontrado')
        return
      }

      await ctx.answerCallbackQuery()

      const texto = await textoDoPrivado(no)
      const imagem = await imagemDoNo(no)
      // Os dois botões que o leitor vê: ler agora e sair dos avisos.
      const teclado = comOptOut(botaoLer(no.id, '📖 Ler agora'))
      const chatId = ctx.chat!.id

      // Preview de verdade: manda exatamente o que ele vai receber.
      try {
        if (imagem) {
          await ctx.api.sendPhoto(chatId, imagem, {
            caption: texto,
            parse_mode: 'Markdown',
            reply_markup: teclado,
          })
        } else {
          await ctx.api.sendMessage(chatId, texto, {
            parse_mode: 'Markdown',
            reply_markup: teclado,
          })
        }
      } catch {
        const puro = texto.replace(/[*_]/g, '')
        if (imagem) {
          await ctx.api.sendPhoto(chatId, imagem, { caption: puro, reply_markup: teclado })
        } else {
          await ctx.api.sendMessage(chatId, puro, { reply_markup: teclado })
        }
      }

      const total = await contarAtivos()
      const foraDaLista = await contarOptOut()

      const kb = new InlineKeyboard()
        .text('📢 Publicar no canal', `nov_canal_${no.id}`)
        .row()
        .text(`💌 Mandar no privado (${total})`, `nov_privado_${no.id}`)
        .row()
        .text('❌ Cancelar', 'nov_cancelar')

      await ctx.reply(
        [
          '☝️ É assim que chega no privado do leitor.',
          '',
          `👥 Receberiam: *${total}*`,
          `🔕 Fora da lista por opção: *${foraDaLista}*`,
          `⏱ Tempo estimado: ~${Math.ceil((total * DELAY_MS) / 1000)}s`,
          '',
          '_No canal vai a versão de sala cheia, sem o botão de sair._',
          '',
          'Onde você quer anunciar?',
        ].join('\n'),
        { parse_mode: 'Markdown', reply_markup: kb },
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'desconhecido'
      await ctx.answerCallbackQuery(`❌ Erro: ${msg}`)
    }
  })

  bot.callbackQuery('nov_cancelar', async (ctx) => {
    if (!autorizado(ctx)) return
    await ctx.answerCallbackQuery('Cancelado')
    await ctx.editMessageText('❌ Anúncio cancelado.')
  })

  bot.callbackQuery(/^nov_canal_(.+)$/, async (ctx) => {
    if (!autorizado(ctx)) return

    try {
      const no = await getNo(idDoCallback(ctx.callbackQuery.data!, 'nov_canal_'))
      if (!no) throw new Error('Conto não encontrado')

      await publicarNoCanal(bot, no)
      await ctx.answerCallbackQuery('✅ Publicado no canal!')
      await ctx.editMessageText('✅ Novidade publicada no canal.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'desconhecido'
      await ctx.answerCallbackQuery(`❌ Erro: ${msg}`)
    }
  })

  bot.callbackQuery(/^nov_privado_(.+)$/, async (ctx) => {
    if (!autorizado(ctx)) return

    if (previewExpirado(ctx.callbackQuery.message?.date)) {
      await ctx.answerCallbackQuery('Preview antigo')
      await ctx.editMessageText('⌛ Esse preview é antigo demais. Refaça o /novidade.')
      return
    }
    if (broadcastRodando()) {
      await ctx.answerCallbackQuery('Já tem um disparo rodando')
      return
    }

    const chatId = ctx.chat!.id
    await ctx.answerCallbackQuery('Disparando...')

    try {
      const no = await getNo(idDoCallback(ctx.callbackQuery.data!, 'nov_privado_'))
      if (!no) throw new Error('Conto não encontrado')

      const texto = await textoDoPrivado(no)
      const puro = texto.replace(/[*_]/g, '')
      const imagem = await imagemDoNo(no)
      const teclado = comOptOut(botaoLer(no.id, '📖 Ler agora'))
      const total = await contarAtivos()

      // A primeira pessoa recebe a foto por URL e o Telegram devolve um file_id
      // que vale para as outras centenas. Sem isso ele rebaixa a imagem a cada
      // envio — é o que faz o disparo arrastar.
      let fileId: string | undefined
      // Markdown quebrado no título/teaser derrubaria todos os envios iguais. Na
      // primeira recusa do Telegram a gente desiste da formatação e segue sem ela.
      let semMarkdown = false

      const mandar = async (destino: number, formatado: boolean) => {
        const legenda = formatado ? texto : puro
        const parse_mode = formatado ? ('Markdown' as const) : undefined

        if (!imagem) {
          return ctx.api.sendMessage(destino, legenda, { parse_mode, reply_markup: teclado })
        }

        const msg = await ctx.api.sendPhoto(destino, fileId ?? imagem, {
          caption: legenda,
          parse_mode,
          reply_markup: teclado,
        })
        // photo vem em tamanhos crescentes — o último é o maior.
        if (!fileId && msg.photo?.length) fileId = msg.photo[msg.photo.length - 1].file_id
        return msg
      }

      const enviar = async (destino: number) => {
        if (!semMarkdown) {
          try {
            return await mandar(destino, true)
          } catch (err) {
            // 400 aqui é quase sempre entidade mal formada; outros erros
            // (bloqueio, flood) sobem para o dispararParaTodos tratar.
            if (!(err instanceof GrammyError) || err.error_code !== 400) throw err
            semMarkdown = true
          }
        }
        return mandar(destino, false)
      }

      await ctx.editMessageText(`📤 Enviando... 0/${total}`)

      const r = await dispararParaTodos(enviar, async (feitos) => {
        try {
          await ctx.editMessageText(`📤 Enviando... ${feitos}/${total}`)
        } catch {
          // Editar é só cosmético; se falhar, o envio continua.
        }
      })

      try {
        await ctx.editMessageText('📤 Envio finalizado.')
      } catch {
        // Cosmético.
      }

      await ctx.api.sendMessage(
        chatId,
        [
          '✅ *Aviso de conto novo enviado*',
          '',
          `📨 Enviados: *${r.enviados}*`,
          `🚫 Bloquearam o bot: *${r.bloqueados}*`,
          `❌ Falhas: *${r.falhas}*`,
          semMarkdown ? '\n_Mandei sem formatação: o título ou o teaser tem * ou _ solto._' : '',
          '',
          '_Quem clicou em "não desejo receber mais" saiu só dos avisos — continua lendo normalmente._',
        ]
          .filter(Boolean)
          .join('\n'),
        { parse_mode: 'Markdown' },
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'desconhecido'
      await ctx.api.sendMessage(chatId, `❌ Erro no disparo: ${msg}`)
    }
  })
}
