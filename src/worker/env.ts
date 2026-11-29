export type AppBindings = {
  Bindings: Env
  Variables: {
    user: { id: string; email: string; name: string } | null
  }
}

export const isAdmin = (env: Env, email: string | undefined) =>
  !!email &&
  (env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase())
