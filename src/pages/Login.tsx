import { useState } from 'react'
import { Button, Input, Label } from '../components/ui'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'

export default function Login() {
  const { enterLocalMode, canCancelLogin, cancelLogin } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function submit() {
    if (!supabase || !email.trim()) return
    const mail = email.trim()

    if (mode === 'reset') {
      setBusy(true)
      setMsg(null)
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(mail, {
          redirectTo: window.location.origin + window.location.pathname,
        })
        if (error) {
          setMsg({ kind: 'err', text: traduz(error.message) })
        } else {
          setMsg({
            kind: 'ok',
            text: 'Se existir uma conta com esse e-mail, enviamos um link de recuperação. Confira também a caixa de spam.',
          })
        }
      } catch (e) {
        setMsg({ kind: 'err', text: traduz(e instanceof Error ? e.message : String(e)) })
      } finally {
        setBusy(false)
      }
      return
    }

    if (!password) return
    if (mode === 'up' && password !== confirmPassword) {
      setMsg({ kind: 'err', text: 'As senhas não coincidem.' })
      return
    }

    setBusy(true)
    setMsg(null)
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password })
        if (error) setMsg({ kind: 'err', text: traduz(error.message) })
      } else {
        const { data, error } = await supabase.auth.signUp({ email: mail, password })
        if (error) return setMsg({ kind: 'err', text: traduz(error.message) })
        if (!data.session) {
          setMsg({
            kind: 'ok',
            text: 'Conta criada! Confira seu e-mail para ativar o acesso antes de entrar.',
          })
        }
      }
    } catch (e) {
      setMsg({ kind: 'err', text: traduz(e instanceof Error ? e.message : String(e)) })
    } finally {
      setBusy(false)
    }
  }

  const mismatch = mode === 'up' && confirmPassword.length > 0 && password !== confirmPassword
  const minPwLen = mode === 'up' ? 8 : 6
  const submitDisabled =
    busy ||
    !email.trim() ||
    (mode !== 'reset' && password.length < minPwLen) ||
    (mode === 'up' && password !== confirmPassword)

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6 py-8">
      <div className="text-center">
        <img src="icon.svg" alt="" className="mx-auto mb-4 h-20 w-20" />
        <h1 className="text-2xl font-bold">Ficha de Treino</h1>
        <p className="mt-1 text-zinc-500">
          {mode === 'reset' ? 'Informe seu e-mail para redefinir a senha.' : 'Monte sua ficha e registre seus treinos.'}
        </p>
      </div>

      <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), void submit())}>
        <label className="block">
          <Label>Seu e-mail</Label>
          <Input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@email.com"
          />
        </label>
        {mode !== 'reset' && (
          <label className="block">
            <Label>Senha</Label>
            <Input
              type="password"
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              required
              minLength={minPwLen}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'up' ? 'Mínimo de 8 caracteres' : 'Sua senha'}
            />
          </label>
        )}
        {mode === 'up' && (
          <label className="block">
            <Label>Confirmar senha</Label>
            <Input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repita a senha"
            />
            {mismatch && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">As senhas não coincidem.</span>}
          </label>
        )}
        <Button variant="primary" size="lg" className="w-full" disabled={submitDisabled}>
          {busy ? 'Aguarde…' : mode === 'in' ? 'Entrar' : mode === 'up' ? 'Criar conta' : 'Enviar link de recuperação'}
        </Button>
        {mode === 'in' && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => {
              setMode('reset')
              setMsg(null)
            }}
          >
            Esqueci minha senha
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          className="w-full"
          onClick={() => {
            setMode(mode === 'in' ? 'up' : 'in')
            setConfirmPassword('')
            setMsg(null)
          }}
        >
          {mode === 'in' ? 'Primeiro acesso? Criar conta' : 'Já tenho conta — Entrar'}
        </Button>
      </form>

      {msg && (
        <p
          className={
            msg.kind === 'ok'
              ? 'rounded-xl bg-emerald-500/10 p-3 text-center text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-xl bg-red-500/10 p-3 text-center text-sm text-red-600 dark:text-red-400'
          }
        >
          {msg.text}
        </p>
      )}

      <div className="space-y-2 border-t border-zinc-200 pt-4 text-center dark:border-zinc-800">
        {canCancelLogin && (
          <Button type="button" variant="secondary" className="w-full" onClick={cancelLogin}>
            Voltar para meus treinos neste aparelho
          </Button>
        )}
        <Button type="button" variant="ghost" className="w-full border border-zinc-200 dark:border-zinc-800" onClick={() => void enterLocalMode()}>
          Usar sem conta (só neste aparelho)
        </Button>
        <p className="text-xs text-zinc-500">
          Seus treinos ficam salvos aqui e podem ser migrados para sua conta depois.
        </p>
      </div>
    </div>
  )
}

function traduz(m: string) {
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos (se for seu primeiro acesso, toque em "Criar conta").'
  if (/user already registered/i.test(m)) return 'Este e-mail já tem conta. Toque em "Já tenho conta — Entrar".'
  if (/email logins are disabled|email provider/i.test(m)) return 'O login por e-mail está temporariamente indisponível. Tente novamente mais tarde.'
  if (/password should be at least/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (/rate limit|security purposes|too many/i.test(m)) return 'Muitas tentativas. Espere alguns minutos e tente de novo.'
  if (/fetch|network|failed to fetch|load failed|timeout/i.test(m)) {
    return navigator.onLine
      ? 'Não foi possível conectar ao servidor agora. Tente novamente em instantes ou use o modo só neste aparelho abaixo.'
      : 'Sem internet. Para entrar na conta pela primeira vez é preciso conexão — ou use o modo só neste aparelho abaixo.'
  }
  return m
}
