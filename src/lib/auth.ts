// Quem pode usar os comandos de bastidor. Sempre por ID numérico: o @username
// pode ser trocado e o nome antigo fica livre pra qualquer pessoa pegar.

export const ADMIN_USER_ID = parseInt(process.env.ADMIN_USER_ID ?? '0', 10)

// @rafaella16s2 — staff: /novidade, /sugerir, /grupo, /painel, /comandos.
export const STAFF_USER_ID = 7418132208

// Admin (dono) ou staff.
export function autorizado(ctx: { from?: { id: number } }): boolean {
  const id = ctx.from?.id
  if (!id) return false
  if (ADMIN_USER_ID && id === ADMIN_USER_ID) return true
  return id === STAFF_USER_ID
}
