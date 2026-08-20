import { GrammyError } from 'grammy'
import { supabase } from './supabase.js'

// Throttle de envio: ~20 msg/s para respeitar o limite de broadcast do Telegram.
export const DELAY_MS = 50
const PAGINA = 1000
// De quantos em quantos envios a barra anda. Editar mensagem tem limite próprio,
// então não dá para atualizar a cada envio — 25 mostra movimento sem estourar.
const PASSO_PROGRESSO = 25

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Um disparo por vez no processo inteiro: dois broadcasts simultâneos estouram
// o limite do Telegram e derrubam os dois.
let emAndamento = false
export function broadcastRodando(): boolean {
  return emAndamento
}

export type ResultadoBroadcast = {
  enviados: number
  bloqueados: number
  falhas: number
}

// Público do broadcast: quem não bloqueou o bot E não pediu para sair dos avisos.
export async function contarAtivos(): Promise<number> {
  const { count, error } = await supabase
    .from('usuarios')
    .select('user_id', { count: 'exact', head: true })
    .eq('ativo', true)
    .eq('receber_avisos', true)

  if (error) throw new Error(error.message)
  return count ?? 0
}

// Quantos ainda usam o bot mas desligaram os avisos — termômetro do broadcast.
export async function contarOptOut(): Promise<number> {
  const { count } = await supabase
    .from('usuarios')
    .select('user_id', { count: 'exact', head: true })
    .eq('ativo', true)
    .eq('receber_avisos', false)

  return count ?? 0
}

// Uma tentativa por usuário, com uma repetição só no flood limit (429).
async function tentarEnviar(
  enviar: (userId: number) => Promise<unknown>,
  userId: number,
): Promise<'ok' | 'bloqueado' | 'falha'> {
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      await enviar(userId)
      return 'ok'
    } catch (err) {
      if (err instanceof GrammyError) {
        // Usuário bloqueou o bot ou desativou a conta.
        if (err.error_code === 403) return 'bloqueado'
        // Flood limit: espera o tempo pedido e tenta de novo uma vez.
        if (err.error_code === 429) {
          await sleep((err.parameters?.retry_after ?? 1) * 1000)
          continue
        }
      }
      return 'falha'
    }
  }
  return 'falha'
}

// Percorre a lista mandando `enviar` para cada usuário, no ritmo que o Telegram
// aceita. Pagina por cursor (user_id), que continua correto mesmo marcando gente
// como inativa no meio do caminho.
export async function dispararParaTodos(
  enviar: (userId: number) => Promise<unknown>,
  aoProgredir?: (feitos: number) => Promise<void>,
): Promise<ResultadoBroadcast> {
  if (emAndamento) throw new Error('Já tem um disparo rodando')
  emAndamento = true

  try {
    const bloquearam: number[] = []
    let enviados = 0
    let falhas = 0
    let feitos = 0
    let ultimoId = 0

    for (;;) {
      const { data, error } = await supabase
        .from('usuarios')
        .select('user_id')
        .eq('ativo', true)
        .eq('receber_avisos', true)
        .gt('user_id', ultimoId)
        .order('user_id', { ascending: true })
        .limit(PAGINA)

      if (error) throw new Error(error.message)
      if (!data?.length) break

      for (const u of data) {
        const resultado = await tentarEnviar(enviar, u.user_id)
        if (resultado === 'ok') enviados++
        else if (resultado === 'bloqueado') bloquearam.push(u.user_id)
        else falhas++

        feitos++
        if (feitos % PASSO_PROGRESSO === 0 && aoProgredir) await aoProgredir(feitos)

        await sleep(DELAY_MS)
      }

      ultimoId = data[data.length - 1].user_id
      if (data.length < PAGINA) break
    }

    // Quem bloqueou sai da lista de uma vez só, no fim. O carimbo de data permite
    // separar, no próximo disparo, quem bloqueou agora de quem já tinha bloqueado
    // há tempos e só foi descoberto aqui.
    if (bloquearam.length > 0) {
      const { error } = await supabase
        .from('usuarios')
        .update({ ativo: false, inativo_em: new Date().toISOString() })
        .in('user_id', bloquearam)
      if (error) console.error('[broadcast] erro ao marcar bloqueados:', error.message)
    }

    return { enviados, bloqueados: bloquearam.length, falhas }
  } finally {
    emAndamento = false
  }
}
