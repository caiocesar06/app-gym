import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { getExerciseGuide } from '../data/exerciseGuides'
import { GLOBAL_EXERCISES, MUSCLES, isAssistedExercise } from '../data/exercises'
import { TEMPLATES } from '../data/templates'

const FORBIDDEN_SNIPPETS = [
  'Ficha do Caio',
  'ombro D',
  'sentir tontura',
  'pressão arterial',
  'queda de pressão',
  'painel do Supabase',
  'Confirm email',
]

describe('catálogo de exercícios e modelos de ficha', () => {
  it('catálogo global tem IDs únicos e grupos musculares válidos', () => {
    const ids = new Set<string>()
    const muscleSet = new Set<string>(MUSCLES)
    for (const ex of GLOBAL_EXERCISES) {
      expect(ids.has(ex.id), `ID duplicado: ${ex.id}`).toBe(false)
      ids.add(ex.id)
      expect(muscleSet.has(ex.muscle), `Músculo inválido em ${ex.name}: ${ex.muscle}`).toBe(true)
      expect(ex.name.trim().length).toBeGreaterThan(0)
    }
    expect(GLOBAL_EXERCISES.length).toBeGreaterThan(50)
  })

  it('todos os modelos de ficha constroem dias e slots válidos', () => {
    const catalogIds = new Set(GLOBAL_EXERCISES.map((e) => e.id))
    for (const tpl of TEMPLATES) {
      const days = tpl.build()
      expect(days.length, `Template vazio: ${tpl.id}`).toBeGreaterThan(0)
      const dayIds = new Set<string>()
      const slotIds = new Set<string>()
      for (const d of days) {
        expect(dayIds.has(d.id), `Dia duplicado em ${tpl.id}`).toBe(false)
        dayIds.add(d.id)
        for (const sl of d.slots) {
          expect(slotIds.has(sl.id), `Slot duplicado em ${tpl.id}/${d.name}`).toBe(false)
          slotIds.add(sl.id)
          expect(sl.options.length, `Slot sem opções em ${tpl.id}/${d.name}/${sl.label}`).toBeGreaterThan(0)
          expect(sl.sets).toBeGreaterThan(0)
          expect(sl.rest).toBeGreaterThanOrEqual(30)
          for (const opt of sl.options) {
            expect(catalogIds.has(opt), `Opção fora do catálogo: ${opt}`).toBe(true)
          }
        }
      }
    }
  })

  it('guias de execução resolvem catálogo, aliases legados e fallback', () => {
    const catalogGuide = getExerciseGuide('g-supino-reto-com-halteres', 'Peito')
    expect(catalogGuide?.target).toBeTruthy()
    expect(catalogGuide?.how).toBeTruthy()

    const aliasGuide = getExerciseGuide('c-remada-articulada', 'Costas')
    expect(aliasGuide?.target).toBeTruthy()
    expect(aliasGuide?.how).toBeTruthy()

    const fallback = getExerciseGuide('c-exercicio-custom-qualquer', 'Outros')
    expect(fallback).toEqual({ target: 'Outros', how: '' })
    expect(getExerciseGuide('c-exercicio-sem-musculo')).toBeNull()

    expect(isAssistedExercise('g-barra-fixa-assistida')).toBe(true)
    expect(isAssistedExercise('g-supino-maquina')).toBe(false)
  })

  it('não expõe textos pessoais ou instruções de dev nos arquivos voltados ao usuário', () => {
    const filesToCheck = [
      'src/data/templates.ts',
      'src/data/exerciseGuides.ts',
      'src/data/exercises.ts',
      'src/pages/Login.tsx',
      'src/pages/Profile.tsx',
      'src/lib/sync.ts',
      'src/lib/import.ts',
    ]

    const matchesForbidden = (text: string, snippet: string) => {
      const escaped = snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`\\b${escaped}\\b`, 'i').test(text)
    }

    for (const rel of filesToCheck) {
      const content = readFileSync(resolve(process.cwd(), rel), 'utf8')
      for (const snippet of FORBIDDEN_SNIPPETS) {
        expect(matchesForbidden(content, snippet), `${rel} contém "${snippet}"`).toBe(false)
      }
    }

    for (const tpl of TEMPLATES) {
      const serialized = JSON.stringify(tpl.build())
      for (const snippet of FORBIDDEN_SNIPPETS) {
        expect(matchesForbidden(serialized, snippet), `Template ${tpl.id} contém "${snippet}"`).toBe(false)
      }
    }
  })
})
