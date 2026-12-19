import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Badge, Button, Card, cx, Empty, Page, Sheet } from '../components/ui'
import { blankDay, TEMPLATES, type Template } from '../data/templates'
import { useAuth } from '../lib/auth'
import { usePlans } from '../lib/hooks'
import { save, uid } from '../lib/repo'

export default function Plans() {
  const { me, viewing } = useAuth()
  const plans = usePlans(viewing)
  const nav = useNavigate()
  const [open, setOpen] = useState(false)

  async function create(t: Template | null) {
    const id = uid()
    await save('plans', {
      id,
      owner_id: viewing,
      name: t?.name ?? 'Minha ficha',
      active: !plans?.some((p) => p.active),
      days: t ? t.build() : [blankDay('Treino A')],
      updated_by: me,
      updated_at: '',
      deleted: false,
    })
    setOpen(false)
    nav(`/fichas/${id}/ver`)
  }

  return (
    <Page title="Fichas" actions={<Button size="sm" variant="primary" onClick={() => setOpen(true)}>+ Nova</Button>}>
      {plans?.length === 0 && (
        <Empty>
          <p className="mb-3">Nenhuma ficha ainda. Comece de um modelo ou do zero.</p>
          <Button variant="primary" onClick={() => setOpen(true)}>Criar ficha</Button>
        </Empty>
      )}
      {plans?.map((p) => {
        const rotDays = p.days.filter((d) => d.rotation)
        const rotSets = rotDays.reduce((a, d) => a + d.slots.reduce((b, sl) => b + sl.sets, 0), 0)
        return (
          <Card key={p.id} className="space-y-3" onClick={() => nav(`/fichas/${p.id}/ver`)}>
            <div className="space-y-1">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1 text-lg font-bold leading-snug">{p.name}</div>
                {p.active && <Badge tone="emerald">ativa</Badge>}
              </div>
              <div className="text-xs text-zinc-500">
                {p.days.length} dia{p.days.length === 1 ? '' : 's'} · {rotSets} séries/sem na rotação
              </div>
            </div>

            {p.days.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {p.days.map((d) => (
                  <span
                    key={d.id}
                    className={cx(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                      d.rotation
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
                    )}
                  >
                    {d.name}
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-2 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
              <Button
                size="sm"
                variant={p.active ? 'primary' : 'secondary'}
                className="flex-1"
                onClick={(e) => {
                  e.stopPropagation()
                  nav(`/fichas/${p.id}/ver`)
                }}
              >
                Ver detalhes
              </Button>
              <Button
                size="sm"
                className="flex-1"
                onClick={(e) => {
                  e.stopPropagation()
                  nav(`/fichas/${p.id}`)
                }}
              >
                Editar
              </Button>
            </div>
          </Card>
        )
      })}

      <Sheet open={open} onClose={() => setOpen(false)} title="Nova ficha">
        <div className="space-y-2">
          {TEMPLATES.map((t) => (
            <Card key={t.id} onClick={() => create(t)}>
              <div className="font-bold">{t.name}</div>
              <div className="mt-0.5 text-sm text-zinc-500">{t.description}</div>
            </Card>
          ))}
          <Card onClick={() => create(null)}>
            <div className="font-bold">Em branco</div>
            <div className="mt-0.5 text-sm text-zinc-500">Monte do zero, exercício por exercício.</div>
          </Card>
          <p className="pt-1 text-center text-xs text-zinc-500">Tudo pode ser editado depois.</p>
        </div>
      </Sheet>
    </Page>
  )
}
