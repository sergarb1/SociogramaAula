import type { Student, Matrix, Metrics, Prediction, Question } from '@/constants'
import { t } from './locales'

function generatePredictions(
  students: Student[],
  choicesCount: Record<string, number>,
  rejectionsCount: Record<string, number>,
  roles: Record<string, string>,
  metrics: Metrics,
  lang: string
): Prediction[] {
  const preds: Prediction[] = []
  const isolated = students.filter(s => (choicesCount[s.id] || 0) === 0)
  const rejected = students.filter(s => (rejectionsCount[s.id] || 0) >= 2)
  const leaders = students.filter(s => roles[s.id] === 'Líder')
  const fill = (key: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), t(key, lang))

  if (isolated.length > 0) {
    preds.push({
      type: 'risk', icon: '⚠️',
      label: t('prediction.risk.isolation', lang),
      desc: fill('prediction.risk.isolationDesc', { n: isolated.length }),
      action: t('prediction.action.mediate', lang),
    })
    if (isolated.length >= 3) preds.push({
      type: 'risk', icon: '🔴',
      label: t('prediction.risk.subgroup', lang),
      desc: fill('prediction.risk.subgroupDesc', { n: isolated.length }),
      action: t('prediction.action.earlyIntervention', lang),
    })
  }
  if (rejected.length >= 2) {
    preds.push({
      type: 'risk', icon: '⚡',
      label: t('prediction.risk.conflict', lang),
      desc: fill('prediction.risk.conflictDesc', { n: rejected.length }),
      action: t('prediction.action.monitor', lang),
    })
  }
  if (leaders.length > 0) {
    preds.push({
      type: 'opportunity', icon: '🌟',
      label: t('prediction.opportunity.leaders', lang),
      desc: fill('prediction.opportunity.leadersDesc', { names: leaders.map(s => s.name).join(', ') }),
      action: t('prediction.action.support', lang),
    })
    if (leaders.length >= 2) preds.push({
      type: 'opportunity', icon: '📋',
      label: t('prediction.opportunity.distribute', lang),
      desc: fill('prediction.opportunity.distributeDesc', { a: leaders[0].name, b: leaders[1].name }),
      action: t('prediction.action.balance', lang),
    })
  }
  if (metrics.cohesion < 20) preds.push({
    type: 'risk', icon: '📉',
    label: t('prediction.risk.lowCohesion', lang),
    desc: t('prediction.risk.lowCohesionDesc', lang),
    action: t('prediction.action.cohesionDynamics', lang),
  })
  if (metrics.cohesion > 60) preds.push({
    type: 'opportunity', icon: '💪',
    label: t('prediction.opportunity.highCohesion', lang),
    desc: t('prediction.opportunity.highCohesionDesc', lang),
    action: t('prediction.action.complexProjects', lang),
  })
  if (isolated.length > 0 || rejected.length > 0) preds.push({
    type: 'info', icon: '💡',
    label: t('prediction.info.intervention', lang),
    desc: t('prediction.info.interventionDesc', lang),
    action: t('prediction.action.mentoring', lang),
  })
  return preds
}

export interface SociogramResult {
  matrix: Matrix
  choicesCount: Record<string, number>
  rejectionsCount: Record<string, number>
  roles: Record<string, string>
  metrics: Metrics
  predictions: Prediction[]
}

export function computeSociogram(
  students: Student[],
  responses: Record<string, Record<string, string[]>>,
  activeQuestions: Question[],
  lang = 'es'
): SociogramResult {
  const n = students.length
  const matrix: Matrix = {}
  for (const s of students) {
    matrix[s.id] = {}
    for (const s2 of students) {
      if (s.id !== s2.id) matrix[s.id][s2.id] = { choice: 0, rejection: 0 }
    }
  }

  for (const [respondentId, answers] of Object.entries(responses)) {
    const respondent = students.find(s => s.id === respondentId)
    if (!respondent) continue
    for (const [qi, chosenIds] of Object.entries(answers)) {
      const q = activeQuestions[parseInt(qi)]
      if (!q) continue
      const isRejection = (q.type || '').includes('Rechazo')
      for (const chosenId of chosenIds) {
        if (matrix[respondentId]?.[chosenId]) {
          if (isRejection) matrix[respondentId][chosenId].rejection += 1
          else matrix[respondentId][chosenId].choice += 1
        }
      }
    }
  }

  const choicesCount = Object.fromEntries(students.map(s => [s.id, 0])) as Record<string, number>
  const rejectionsCount = Object.fromEntries(students.map(s => [s.id, 0])) as Record<string, number>
  let reciprocityCount = 0, reciprocityPossible = 0
  let totalChoices = 0

  for (const s1 of students) {
    for (const s2 of students) {
      if (s1.id === s2.id) continue
      const m = matrix[s1.id][s2.id]
      if (m.choice > 0) { choicesCount[s2.id] += m.choice; totalChoices++ }
      if (m.rejection > 0) rejectionsCount[s2.id] += m.rejection
    }
  }

  for (let i = 0; i < students.length; i++) {
    for (let j = i + 1; j < students.length; j++) {
      const a = students[i].id, b = students[j].id
      reciprocityPossible++
      if (matrix[a][b].choice > 0 && matrix[b][a].choice > 0) reciprocityCount++
    }
  }

  const totalPossible = n * (n - 1)
  const cohesion = reciprocityPossible ? (reciprocityCount / reciprocityPossible) * 100 : 0
  const density = totalPossible ? (totalChoices / totalPossible) * 100 : 0
  const isolated = students.filter(s => choicesCount[s.id] === 0)
  const isolationIndex = n ? (isolated.length / n) * 100 : 0

  const popular = [...students].sort((a, b) => choicesCount[b.id] - choicesCount[a.id])
  const rejected = [...students].sort((a, b) => rejectionsCount[b.id] - rejectionsCount[a.id])

  const roles: Record<string, string> = {}
  for (const s of students) {
    const c = choicesCount[s.id], r = rejectionsCount[s.id]
    if (c === 0 && r === 0) roles[s.id] = 'Aislado'
    else if (c >= 3 && (c / (c + r || 1)) > 0.65) roles[s.id] = 'Líder'
    else if (c >= 2 && (c / (c + r || 1)) > 0.5) roles[s.id] = 'Popular'
    else if (r >= 2 && r >= c) roles[s.id] = 'Rechazado'
    else if (c > 0 && r > 0 && Math.abs(c - r) <= 1) roles[s.id] = 'Puente'
    else roles[s.id] = 'Neutro'
  }

  const metrics: Metrics = {
    cohesion: Math.round(cohesion),
    density: Math.round(density),
    isolationIndex: Math.round(isolationIndex),
    reciprocity: reciprocityPossible ? Math.round((reciprocityCount / reciprocityPossible) * 100) : 0,
    mostPopular: popular[0] && choicesCount[popular[0].id] > 0 ? popular[0].name : '-',
    mostRejected: rejected[0] && rejectionsCount[rejected[0].id] > 0 ? rejected[0].name : '-',
    isolatedCount: isolated.length,
    totalStudents: n,
    answeredCount: Object.keys(responses).length,
  }

  const predictions = generatePredictions(students, choicesCount, rejectionsCount, roles, metrics, lang)
  return { matrix, choicesCount, rejectionsCount, roles, metrics, predictions }
}

export function computeFromMatrix(students: Student[], matrix: Matrix, lang = 'es'): SociogramResult {
  const choicesCount = Object.fromEntries(students.map(s => [s.id, 0])) as Record<string, number>
  const rejectionsCount = Object.fromEntries(students.map(s => [s.id, 0])) as Record<string, number>

  for (const s1 of students) {
    for (const s2 of students) {
      if (s1.id === s2.id) continue
      const m = matrix[s1.id]?.[s2.id]
      if (!m) continue
      if (m.choice > 0) choicesCount[s2.id] += m.choice
      if (m.rejection > 0) rejectionsCount[s2.id] += m.rejection
    }
  }

  let reciprocityCount = 0, reciprocityPossible = 0
  for (let i = 0; i < students.length; i++) {
    for (let j = i + 1; j < students.length; j++) {
      const a = students[i].id, b = students[j].id
      reciprocityPossible++
      if (matrix[a]?.[b]?.choice > 0 && matrix[b]?.[a]?.choice > 0) reciprocityCount++
    }
  }

  const n = students.length
  let totalChoices = Object.values(choicesCount).reduce((a, b) => a + b, 0)
  const totalPossible = n * (n - 1)
  const cohesion = reciprocityPossible ? (reciprocityCount / reciprocityPossible) * 100 : 0
  const density = totalPossible ? (totalChoices / totalPossible) * 100 : 0
  const isolated = students.filter(s => choicesCount[s.id] === 0)
  const isolationIndex = n ? (isolated.length / n) * 100 : 0

  const roles: Record<string, string> = {}
  for (const s of students) {
    const c = choicesCount[s.id], r = rejectionsCount[s.id]
    if (c === 0 && r === 0) roles[s.id] = 'Aislado'
    else if (c >= 3 && (c / (c + r || 1)) > 0.65) roles[s.id] = 'Líder'
    else if (c >= 2 && (c / (c + r || 1)) > 0.5) roles[s.id] = 'Popular'
    else if (r >= 2 && r >= c) roles[s.id] = 'Rechazado'
    else if (c > 0 && r > 0 && Math.abs(c - r) <= 1) roles[s.id] = 'Puente'
    else roles[s.id] = 'Neutro'
  }

  const popular = [...students].sort((a, b) => choicesCount[b.id] - choicesCount[a.id])
  const rejected = [...students].sort((a, b) => rejectionsCount[b.id] - rejectionsCount[a.id])

  const metrics: Metrics = {
    cohesion: Math.round(cohesion),
    density: Math.round(density),
    isolationIndex: Math.round(isolationIndex),
    reciprocity: reciprocityPossible ? Math.round((reciprocityCount / reciprocityPossible) * 100) : 0,
    mostPopular: popular[0] && choicesCount[popular[0].id] > 0 ? popular[0].name : '-',
    mostRejected: rejected[0] && rejectionsCount[rejected[0].id] > 0 ? rejected[0].name : '-',
    isolatedCount: isolated.length,
    totalStudents: n,
    answeredCount: totalChoices > 0 ? n : 0,
  }

  const predictions = generatePredictions(students, choicesCount, rejectionsCount, roles, metrics, lang)
  return { matrix, choicesCount, rejectionsCount, roles, metrics, predictions }
}
