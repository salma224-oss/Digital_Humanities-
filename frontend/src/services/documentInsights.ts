/**
 * Interprétation locale du document analysé — transforme entités brutes en sens lisible.
 */

import type { Entity, Relation } from '@/types'

function normName(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
}

function parseYear(entity: Entity): number | null {
  const raw = entity.date || entity.context?.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/)?.[1]
  if (!raw) return null
  const y = parseInt(String(raw).slice(0, 4), 10)
  return y > 0 && y < 2200 ? y : null
}

function findEntity(entities: Entity[], name: string): Entity | undefined {
  const key = normName(name)
  return entities.find(
    e => normName(e.name) === key || (e.normalizedName && normName(e.normalizedName) === key),
  )
}

export interface DocumentUnderstanding {
  headline: string
  narrative: string
  geographicReading: string
  temporalReading: string
  networkReading: string
  keyMoments: Array<{ year: number; label: string; entities: string[] }>
  placeRoles: Array<{ name: string; role: string; context?: string }>
  relationStories: Array<{ text: string }>
  readingQuestions: string[]
}

export function buildDocumentUnderstanding(
  entities: Entity[],
  relations: Relation[],
  originalText = '',
): DocumentUnderstanding {
  const byType = (t: string) => entities.filter(e => e.type === t)
  const persons = byType('PER')
  const places = byType('LOC').filter(e => e.latitude != null && e.longitude != null)
  const allPlaces = byType('LOC')
  const events = byType('EVT')
  const orgs = byType('ORG')

  const dated = entities
    .map(e => ({ entity: e, year: parseYear(e) }))
    .filter((x): x is { entity: Entity; year: number } => x.year != null)
    .sort((a, b) => a.year - b.year)

  const yearSpan =
    dated.length >= 2
      ? `${dated[0].year} — ${dated[dated.length - 1].year}`
      : dated.length === 1
        ? String(dated[0].year)
        : null

  const headline =
    yearSpan && allPlaces.length > 0
      ? `Récit spatial et temporel (${yearSpan}) autour de ${allPlaces.slice(0, 2).map(p => p.name).join(' et ')}`
      : allPlaces.length > 0
        ? `Géographie du récit : ${allPlaces.slice(0, 3).map(p => p.name).join(', ')}`
        : persons.length > 0
          ? `Réseau de ${persons.length} figure(s) et ${relations.length} lien(s) détecté(s)`
          : 'Analyse sémantique de votre document'

  const excerpt = originalText.trim().slice(0, 280)
  const narrative = excerpt
    ? `Votre texte évoque ${entities.length} éléments nommés. Extrait central : « ${excerpt}${originalText.length > 280 ? '…' : ''} ». Les visualisations ci-dessous relient ces noms à leur rôle dans le récit — pas seulement leur position sur une carte ou une frise.`
    : `Le document met en scène ${persons.length} personnage(s), ${allPlaces.length} lieu(x), ${events.length} événement(s) et ${orgs.length} organisation(s). Explorez chaque vue pour comprendre comment ils s'articulent.`

  const geographicReading =
    places.length === 0
      ? allPlaces.length > 0
        ? `${allPlaces.length} lieu(x) nommé(s) dans le texte n'ont pas pu être géolocalisés avec certitude — concentrez-vous sur la frise ou le graphe pour le sens du récit.`
        : 'Peu de toponymes exploitables : le sens du document est surtout temporel ou relationnel.'
      : places.length === 1
        ? `${places[0].name} concentre l'action géographique : c'est le pivot spatial du récit. Cliquez le marqueur rouge pour lire le passage source.`
        : `L'action se déploie entre ${places.slice(0, 4).map(p => p.name).join(', ')}${places.length > 4 ? ` et ${places.length - 4} autre(s) lieu(x)` : ''}. Les marqueurs rouges matérialisent où le texte « ancre » le récit dans l'espace.`

  const temporalReading =
    dated.length === 0
      ? 'Aucune date fiable : la chronologie doit être inférée via les relations ou le contexte des phrases.'
      : dated.length === 1
        ? `Le récit gravite autour de ${dated[0].year}, avec ${dated[0].entity.name} comme repère temporel majeur.`
        : `Sur ${yearSpan}, ${dated.length} repères temporels structurent une progression : de « ${dated[0].entity.name} » (${dated[0].year}) vers « ${dated[dated.length - 1].entity.name} » (${dated[dated.length - 1].year}).`

  const hub = new Map<string, number>()
  relations.forEach(r => {
    const s = findEntity(entities, r.sourceName)?.id || r.sourceId
    const t = findEntity(entities, r.targetName)?.id || r.targetId
    if (s) hub.set(s, (hub.get(s) || 0) + 1)
    if (t) hub.set(t, (hub.get(t) || 0) + 1)
  })
  const topHub = [...hub.entries()].sort((a, b) => b[1] - a[1])[0]
  const hubEntity = topHub ? entities.find(e => e.id === topHub[0]) : undefined

  const networkReading =
    relations.length === 0
      ? 'Peu de liens explicites : le sens repose surtout sur la co-occurrence des noms dans le texte.'
      : hubEntity
        ? `« ${hubEntity.name} » relie le plus d'éléments (${topHub![1]} connexion(s)) — c'est probablement le pivot narratif du document.`
        : `${relations.length} relation(s) tissent un réseau entre personnages, lieux et événements.`

  const keyMoments: DocumentUnderstanding['keyMoments'] = []
  const byYear = new Map<number, string[]>()
  dated.forEach(({ entity, year }) => {
    const list = byYear.get(year) || []
    list.push(entity.name)
    byYear.set(year, list)
  })
  byYear.forEach((names, year) => {
    keyMoments.push({
      year,
      label: names.length > 2 ? `${names.length} événements convergent` : names.join(' · '),
      entities: names,
    })
  })

  const placeRoles: DocumentUnderstanding['placeRoles'] = allPlaces.slice(0, 6).map(p => {
    const linked = relations.filter(r => {
      const sn = normName(r.sourceName)
      const tn = normName(r.targetName)
      const pn = normName(p.name)
      return sn === pn || tn === pn
    })
    const role =
      linked.length > 0
        ? `Relié à ${linked.slice(0, 2).map(r => {
            const other = normName(r.sourceName) === normName(p.name) ? r.targetName : r.sourceName
            return other
          }).join(', ')}`
        : p.context
          ? 'Mentionné dans le passage source'
          : 'Point géographique du récit'
    return { name: p.name, role, context: p.context?.slice(0, 120) }
  })

  const REL_MEANINGS: Record<string, string> = {
    located_in: 'se situe à',
    part_of: 'fait partie de',
    participated_in: 'participe à',
    was_present_in: 'est présent à',
    knows: 'est lié à',
    related_to: 'est associé à',
  }

  const relationStories: DocumentUnderstanding['relationStories'] = relations
    .slice(0, 8)
    .map(r => {
      const verb = REL_MEANINGS[r.type] || r.type.replace(/_/g, ' ')
      return {
        text: `« ${r.sourceName} » ${verb} « ${r.targetName} » — ce lien aide à comprendre pourquoi ces deux éléments apparaissent ensemble dans votre document.`,
      }
    })

  const readingQuestions: string[] = []
  if (places.length >= 2) {
    readingQuestions.push('Pourquoi le récit fait-il transiter l\'action entre ces lieux ?')
  }
  if (dated.length >= 2) {
    readingQuestions.push('Quel enchaînement causal relie les dates extraites ?')
  }
  if (hubEntity) {
    readingQuestions.push(`Quel rôle central joue « ${hubEntity.name} » dans l'argument du texte ?`)
  }
  if (events.length > 0) {
    readingQuestions.push('Quels événements déclenchent les changements décrits ?')
  }
  if (readingQuestions.length === 0) {
    readingQuestions.push('Quelle thèse ou quelle situation le document cherche-t-il à décrire ?')
  }

  return {
    headline,
    narrative,
    geographicReading,
    temporalReading,
    networkReading,
    keyMoments,
    placeRoles,
    relationStories,
    readingQuestions,
  }
}
