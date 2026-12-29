import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Card, Input, Label, LazyInput, Page, RestStepper, TextArea, Toggle } from '../components/ui'
import { REST_HEAVY, REST_NORMAL } from '../data/templates'
import { useAuth } from '../lib/auth'
import { db, type Settings } from '../lib/db'
import {
  buildBackupJson,
  buildFullMarkdown,
  copyText,
  downloadText,
  formatPlanMarkdown,
  fullExportFilename,
  loadOwnerSnapshot,
  planExportFilename,
} from '../lib/export'
import { useLinks, usePendingCount, useProfile, useProfiles } from '../lib/hooks'
import { importJsonData } from '../lib/import'
import { mutate } from '../lib/repo'
import { supabase } from '../lib/supabase'
import { syncNow, useSyncState } from '../lib/sync'

export default function Profile() {
  const { me, email, isLocalMode, offlineSession, openLogin, signOut, setViewing } = useAuth()
  const profile = useProfile(me)
  const nav = useNavigate()
  const noBackend = !supabase
  const local = noBackend || isLocalMode

  if (!profile) return <Page title="Perfil"><p className="text-zinc-500">Carregando perfil…</p></Page>

  const setProfile = (patch: Partial<typeof profile>) => mutate('profiles', me, (p) => ({ ...p, ...patch }))
  const setSettings = (patch: Partial<Settings>) => mutate('profiles', me, (p) => ({ ...p, settings: { ...p.settings, ...patch } }))
  const st = profile.settings
  const weeklyGoal = st.weeklyGoal ?? 4

  return (
    <Page title="Perfil">
      {noBackend && (
        <div className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
          <b>Modo local:</b> os dados ficam só neste navegador (sem login e sem sincronização). Configure o servidor para usar em vários aparelhos.
        </div>
      )}

      {!noBackend && isLocalMode && (
        <Card className="space-y-2 border-amber-400/50 bg-amber-50 dark:bg-amber-500/10">
          <div className="text-sm font-semibold text-amber-800 dark:text-amber-300">Usando sem conta (só neste aparelho)</div>
          <p className="text-xs text-amber-700 dark:text-amber-400">
            Seus treinos e fichas estão salvos aqui. Entre na sua conta para sincronizar e manter backup na nuvem.
          </p>
          <Button size="sm" variant="primary" className="w-full" onClick={openLogin}>
            Entrar na minha conta (migrar dados)
          </Button>
        </Card>
      )}

      <Card className="space-y-3">
        <label className="block">
          <Label>Nome</Label>
          <LazyInput value={profile.name} placeholder="Seu nome" onCommit={(v) => setProfile({ name: v.trim() })} />
        </label>
        {email && <div className="text-sm text-zinc-500">E-mail: {email}</div>}
        <label className="block">
          <Label hint="seu treinador também vê">Restrições e observações</Label>
          <LazyInput multiline value={profile.notes} placeholder="Ex.: dor no joelho, preferência por halteres, cuidados ou restrições…" onCommit={(v) => setProfile({ notes: v.trim() })} />
        </label>
        <label className="block">
          <Label hint="aparece no Início; seu treinador também pode personalizar">Orientações / lembretes do Início</Label>
          <LazyInput
            multiline
            value={st.coachNote ?? ''}
            placeholder="Ex.: foco da fase, metas da semana, lembretes pessoais…"
            onCommit={(v) => setSettings({ coachNote: v.trim() || undefined })}
          />
        </label>
      </Card>

      <Card className="space-y-3">
        <div className="font-bold">Treino</div>
        <div className="flex items-center justify-between">
          <Label>Meta de treinos por semana</Label>
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              className="h-9 w-9 rounded-lg bg-zinc-200 text-lg font-bold dark:bg-zinc-800"
              aria-label="Diminuir meta semanal"
              onClick={() => setSettings({ weeklyGoal: Math.max(1, weeklyGoal - 1) })}
            >
              −
            </button>
            <span className="w-10 text-center font-semibold tabular-nums">{weeklyGoal}</span>
            <button
              type="button"
              className="h-9 w-9 rounded-lg bg-zinc-200 text-lg font-bold dark:bg-zinc-800"
              aria-label="Aumentar meta semanal"
              onClick={() => setSettings({ weeklyGoal: Math.min(7, weeklyGoal + 1) })}
            >
              +
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <Label>Descanso padrão (pesados)</Label>
          <RestStepper value={st.restHeavy ?? REST_HEAVY} min={30} max={300} onChange={(v) => setSettings({ restHeavy: v ?? REST_HEAVY })} />
        </div>
        <div className="flex items-center justify-between">
          <Label>Descanso padrão (demais)</Label>
          <RestStepper value={st.restNormal ?? REST_NORMAL} min={30} max={300} onChange={(v) => setSettings({ restNormal: v ?? REST_NORMAL })} />
        </div>
        <p className="text-xs text-zinc-500">Usado ao criar exercícios novos na ficha. Cada exercício pode ter seu próprio alvo.</p>
        <Toggle checked={st.sound !== false} onChange={(v) => setSettings({ sound: v })} label="Som ao fim do descanso" />
        <Toggle checked={st.vibrate !== false} onChange={(v) => setSettings({ vibrate: v })} label="Vibrar ao fim do descanso" />
      </Card>

      {!local && <CoachSection onView={(id) => (setViewing(id), nav('/'))} />}
      {!local && <SyncSection offlineSession={offlineSession} onReconnect={openLogin} />}

      <Card className="space-y-2">
        <div className="font-bold">Instalar no celular</div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          <b>iPhone (Safari):</b> botão Compartilhar → “Adicionar à Tela de Início”.<br />
          <b>Android (Chrome):</b> menu ⋮ → “Instalar app” ou “Adicionar à tela inicial”.
        </p>
      </Card>

      <Card className="space-y-2">
        <div className="font-bold">Seus dados</div>
        <ExportButtons ownerId={me} />
        <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <ImportSection ownerId={me} />
        </div>
        {!local && <ChangePassword />}
        {!local && (
          <Button
            className="w-full"
            onClick={async () => {
              const pending = await db.outbox.count()
              if (pending && !confirm(`Há ${pending} alteração(ões) ainda não sincronizada(s). Se sair agora, elas serão perdidas. Sair mesmo assim?`)) return
              await signOut()
            }}
          >
            Sair
          </Button>
        )}
        {!local && <DeleteAccount />}
      </Card>
    </Page>
  )
}

function CoachSection({ onView }: { onView: (id: string) => void }) {
  const { coaches, trainees } = useLinks()
  const profiles = useProfiles()
  const [mail, setMail] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const nameOf = (id: string) => {
    const p = profiles.find((x) => x.id === id)
    return p?.name || p?.email || 'Carregando…'
  }

  async function add() {
    if (!mail.trim()) return
    setBusy(true)
    setMsg('')
    const { data, error } = await supabase!.rpc('link_coach', { coach_email: mail.trim() })
    setBusy(false)
    if (error) return setMsg(navigator.onLine ? error.message : 'Sem conexão. Tente de novo com internet.')
    setMail('')
    setMsg(`${data} agora é seu treinador e pode montar e acompanhar sua ficha.`)
    await syncNow()
  }

  async function unlink(id: string, who: string) {
    if (!confirm(`Desfazer o vínculo com ${who}?`)) return
    const { error } = await supabase!.from('coach_links').delete().eq('id', id)
    if (error) return alert(navigator.onLine ? error.message : 'Sem conexão.')
    await db.links.delete(id)
    await syncNow()
  }

  return (
    <Card className="space-y-3">
      <div className="font-bold">Treinador</div>
      {coaches.map((l) => (
        <div key={l.id} className="flex items-center justify-between gap-2">
          <span>{nameOf(l.coach_id)}</span>
          <Button size="sm" variant="ghost" onClick={() => unlink(l.id, nameOf(l.coach_id))}>Remover</Button>
        </div>
      ))}
      <p className="text-sm text-zinc-500">
        Um treinador pode montar e editar suas fichas e ver seus treinos. Ele precisa ter entrado no app pelo menos uma vez.
      </p>
      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), void add())}>
        <Input type="email" placeholder="E-mail do treinador" value={mail} onChange={(e) => setMail(e.target.value)} />
        <Button variant="primary" disabled={busy}>Adicionar</Button>
      </form>
      {msg && <p className="text-sm">{msg}</p>}

      {trainees.length > 0 && (
        <>
          <div className="border-t border-zinc-200 pt-3 font-bold dark:border-zinc-800">Meus alunos</div>
          {trainees.map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-2">
              <span>{nameOf(l.trainee_id)}</span>
              <div className="flex gap-1">
                <Button size="sm" onClick={() => onView(l.trainee_id)}>Ver ficha</Button>
                <Button size="sm" variant="ghost" onClick={() => unlink(l.id, nameOf(l.trainee_id))}>Remover</Button>
              </div>
            </div>
          ))}
        </>
      )}
    </Card>
  )
}

function SyncSection({ offlineSession, onReconnect }: { offlineSession: boolean; onReconnect: () => void }) {
  const sync = useSyncState()
  const pending = usePendingCount()
  const label = {
    idle: 'Aguardando',
    syncing: 'Sincronizando…',
    ok: 'Tudo sincronizado',
    offline: 'Sem internet — os dados ficam salvos neste aparelho',
    error: 'Servidor indisponível — seus dados continuam salvos neste aparelho',
    local: 'Modo local',
  }[sync.state]
  return (
    <Card className="space-y-2">
      <div className="font-bold">Sincronização</div>
      {offlineSession && (
        <div className="rounded-lg bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
          Você está em sessão offline porque o servidor não respondeu. Seus treinos ficam salvos localmente até reconectar.
        </div>
      )}
      <div className="text-sm">
        {label}
        {pending > 0 && ` · ${pending} alteração(ões) pendente(s)`}
      </div>
      {sync.lastOk && <div className="text-xs text-zinc-500">Última sincronização: {new Date(sync.lastOk).toLocaleTimeString('pt-BR')}</div>}
      {sync.state === 'error' && <div className="text-xs text-red-600 dark:text-red-400">{sync.lastError}</div>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => syncNow()}>Sincronizar agora</Button>
        {(offlineSession || sync.state === 'error') && (
          <Button size="sm" variant="primary" onClick={onReconnect}>Reconectar conta</Button>
        )}
      </div>
    </Card>
  )
}

function ChangePassword() {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  if (!open) {
    return (
      <Button className="w-full" onClick={() => setOpen(true)}>
        Alterar senha
      </Button>
    )
  }

  const mismatch = confirmPassword.length > 0 && password !== confirmPassword

  async function submit() {
    if (!supabase) return
    if (password.length < 6) {
      setMsg({ kind: 'err', text: 'A nova senha precisa ter pelo menos 6 caracteres.' })
      return
    }
    if (password !== confirmPassword) {
      setMsg({ kind: 'err', text: 'As senhas não coincidem.' })
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        const m = error.message
        setMsg({
          kind: 'err',
          text: /same_password|different from the old/i.test(m)
            ? 'A nova senha precisa ser diferente da atual.'
            : /password should be at least/i.test(m)
              ? 'A senha precisa ter pelo menos 6 caracteres.'
              : /fetch|network|failed/i.test(m)
                ? 'Sem conexão com o servidor. Tente novamente com internet.'
                : m,
        })
        return
      }
      setPassword('')
      setConfirmPassword('')
      setMsg({ kind: 'ok', text: 'Senha atualizada com sucesso.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="space-y-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className="text-sm font-semibold">Alterar senha</div>
      <Input
        type="password"
        autoComplete="new-password"
        minLength={6}
        placeholder="Nova senha (mín. 6 caracteres)"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Input
        type="password"
        autoComplete="new-password"
        minLength={6}
        placeholder="Confirmar nova senha"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
      />
      {mismatch && <p className="text-xs text-red-600 dark:text-red-400">As senhas não coincidem.</p>}
      {msg && (
        <p className={msg.kind === 'ok' ? 'text-xs text-emerald-600 dark:text-emerald-400' : 'text-xs text-red-600 dark:text-red-400'}>
          {msg.text}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          className="flex-1"
          onClick={() => {
            setOpen(false)
            setPassword('')
            setConfirmPassword('')
            setMsg(null)
          }}
        >
          Fechar
        </Button>
        <Button type="submit" variant="primary" className="flex-1" disabled={busy || password.length < 6 || password !== confirmPassword}>
          {busy ? 'Salvando…' : 'Salvar senha'}
        </Button>
      </div>
    </form>
  )
}

function DeleteAccount() {
  const { signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  if (!open) return <Button variant="danger" className="w-full" onClick={() => setOpen(true)}>Excluir minha conta</Button>
  return (
    <div className="space-y-2 rounded-xl bg-red-500/10 p-3">
      <p className="text-sm">Isso apaga <b>permanentemente</b> sua conta, fichas e histórico. Digite <b>EXCLUIR</b> para confirmar.</p>
      <Input value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => setOpen(false)}>Cancelar</Button>
        <Button
          variant="danger"
          className="flex-1"
          disabled={text !== 'EXCLUIR'}
          onClick={async () => {
            const { error } = await supabase!.rpc('delete_my_account')
            if (error) return alert(navigator.onLine ? error.message : 'Sem conexão.')
            await signOut()
          }}
        >
          Excluir
        </Button>
      </div>
    </div>
  )
}

function ImportSection({ ownerId }: { ownerId: string }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function runImport(raw: string) {
    if (!raw.trim()) return
    setBusy(true)
    setMsg(null)
    try {
      const r = await importJsonData(raw, ownerId)
      const parts: string[] = []
      if (r.importedSessions > 0) parts.push(`${r.importedSessions} treino(s)`)
      if (r.importedPlans > 0) parts.push(`${r.importedPlans} ficha(s)`)
      if (r.importedExercises > 0) parts.push(`${r.importedExercises} exercício(s)`)
      const skipped = r.skippedSessions > 0 ? ` (${r.skippedSessions} já existente(s)/ignorado(s))` : ''
      setMsg({
        kind: 'ok',
        text: parts.length
          ? `Importado com sucesso: ${parts.join(', ')}${skipped}.`
          : `Nada novo para importar${skipped}.`,
      })
      setText('')
      setPasteOpen(false)
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="text-sm font-semibold">Importar histórico / backup (.json)</div>
      <p className="text-xs text-zinc-500">
        Aceita backups (.json) exportados por este app. Duplicatas são ignoradas automaticamente.
      </p>
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          await runImport(await f.text())
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? 'Importando…' : 'Escolher arquivo'}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setPasteOpen(!pasteOpen)}>
          {pasteOpen ? 'Fechar texto' : 'Colar JSON'}
        </Button>
      </div>
      {pasteOpen && (
        <div className="space-y-2">
          <TextArea
            rows={4}
            placeholder="Cole aqui o JSON exportado…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="font-mono text-xs"
          />
          <Button size="sm" variant="primary" className="w-full" disabled={busy || !text.trim()} onClick={() => void runImport(text)}>
            {busy ? 'Importando…' : 'Importar JSON'}
          </Button>
        </div>
      )}
      {msg && (
        <p className={msg.kind === 'ok' ? 'text-xs text-emerald-600 dark:text-emerald-400' : 'text-xs text-red-600 dark:text-red-400'}>
          {msg.text}
        </p>
      )}
    </div>
  )
}

function ExportButtons({ ownerId }: { ownerId: string }) {
  const [status, setStatus] = useState('')

  function flash(msg: string) {
    setStatus(msg)
    setTimeout(() => setStatus(''), 2500)
  }

  async function copyAll() {
    const md = await buildFullMarkdown(ownerId)
    const ok = await copyText(md)
    flash(ok ? 'Resumo copiado para a área de transferência.' : 'Não foi possível copiar — use a opção de exportar arquivo.')
  }

  async function downloadActivePlan() {
    const snap = await loadOwnerSnapshot(ownerId)
    const plan = snap.plans.find((p) => p.active) ?? snap.plans[0]
    if (!plan) return flash('Você ainda não tem nenhuma ficha cadastrada.')
    const md = formatPlanMarkdown(plan, snap.exMap, {
      ownerName: snap.profile?.name || snap.profile?.email,
      notes: snap.profile?.notes,
    })
    downloadText(planExportFilename(plan.name), md, 'text/markdown;charset=utf-8')
    flash('Ficha exportada em Markdown.')
  }

  async function downloadAllMarkdown() {
    const md = await buildFullMarkdown(ownerId)
    downloadText(fullExportFilename('md'), md, 'text/markdown;charset=utf-8')
    flash('Ficha e histórico exportados em Markdown.')
  }

  async function downloadJson() {
    const json = await buildBackupJson(ownerId)
    downloadText(fullExportFilename('json'), json, 'application/json;charset=utf-8')
    flash('Backup JSON exportado.')
  }

  return (
    <div className="space-y-2">
      <Button variant="primary" className="w-full" onClick={() => void copyAll()}>
        Copiar ficha + treinos (Markdown)
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => void downloadActivePlan()}>Exportar ficha (.md)</Button>
        <Button onClick={() => void downloadAllMarkdown()}>Exportar tudo (.md)</Button>
      </div>
      <Button className="w-full" onClick={() => void downloadJson()}>
        Exportar backup completo (.json)
      </Button>
      {status && <p className="text-xs text-emerald-600 dark:text-emerald-400">{status}</p>}
    </div>
  )
}
