import { get, set, del } from 'idb-keyval'
import type { Group, Student } from '@/constants'

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

export async function loadGroups(): Promise<Group[]> {
  return (await get<Group[]>('sociogram-groups')) || []
}

export async function saveGroups(groups: Group[]): Promise<void> {
  await set('sociogram-groups', JSON.parse(JSON.stringify(groups)))
}

export interface Responses {
  [respondentId: string]: {
    [questionIndex: string]: string[]
  }
}

export async function loadResponses(groupId: string): Promise<Responses> {
  return (await get<Responses>(`sociogram-responses-${groupId}`)) || {}
}

export async function saveResponses(groupId: string, responses: Responses): Promise<void> {
  await set(`sociogram-responses-${groupId}`, JSON.parse(JSON.stringify(responses)))
}

export interface DistData {
  grid: Student[][][]
  size: number
  cols: number
}

export async function saveDistribution(groupId: string, distGrid: Student[][][], distSize: number, distCols: number): Promise<void> {
  const gridIds = distGrid.map(row => row.map(table => table.map(s => s.id)))
  await set(`sociogram-dist-${groupId}`, { grid: gridIds, size: distSize, cols: distCols })
}

export async function loadDistribution(groupId: string, students: Student[]): Promise<DistData | null> {
  const data = await get<{ grid: string[][][]; size: number; cols: number } | undefined>(`sociogram-dist-${groupId}`)
  if (!data) return null
  const map = Object.fromEntries(students.map(s => [s.id, s]))
  const grid = data.grid.map(row => row.map(ids => ids.map(id => map[id]).filter(Boolean)))
  return { grid: grid.filter(row => row.some(t => t.length)), size: data.size, cols: data.cols }
}

export async function deleteGroupData(groupId: string): Promise<void> {
  await del(`sociogram-responses-${groupId}`)
  await del(`sociogram-dist-${groupId}`)
}

export async function exportAllData(): Promise<void> {
  const groups = await loadGroups()
  const allResponses: Record<string, Responses> = {}
  const distributions: Record<string, { grid: string[][][]; size: number; cols: number }> = {}
  for (const g of groups) {
    allResponses[g.id] = await loadResponses(g.id)
    const d = await get<{ grid: string[][][]; size: number; cols: number } | undefined>(`sociogram-dist-${g.id}`)
    if (d) distributions[g.id] = d
  }
  const data = { version: 1, exportDate: new Date().toISOString(), groups, responses: allResponses, distributions }
  downloadJSON(data, `sociograma-${new Date().toISOString().slice(0, 10)}.json`)
}

export async function importFromFile(file: File): Promise<Group[]> {
  const text = await file.text()
  const data = JSON.parse(text)
  if (!data || !Array.isArray(data.groups)) throw new Error('Invalid format')
  const groups = (data.groups as unknown[]).filter((g): g is Group => {
    if (!g || typeof g !== 'object') return false
    const grp = g as Partial<Group>
    return typeof grp.id === 'string' && typeof grp.name === 'string' && Array.isArray(grp.students)
  })
  if (!groups.length) throw new Error('Invalid format')
  await saveGroups(groups)
  if (data.responses && typeof data.responses === 'object') {
    for (const [gid, responses] of Object.entries(data.responses as Record<string, Responses>))
      await saveResponses(gid, responses)
  }
  if (data.distributions && typeof data.distributions === 'object') {
    for (const [gid, d] of Object.entries(data.distributions as Record<string, { grid: string[][][]; size: number; cols: number }>)) {
      if (d && Array.isArray(d.grid)) await set(`sociogram-dist-${gid}`, d)
    }
  }
  return groups
}

export function downloadJSON(obj: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
