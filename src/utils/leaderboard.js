import { DEPARTMENTS, POINTS_SYSTEM } from '@/config/constants'

function singleDeptWeights(dept) {
  return DEPARTMENTS.includes(dept) ? { [dept]: 1 } : {}
}

function weightsFromRegistrations(list) {
  const counts = {}
  let total = 0
  list.forEach((r) => {
    if (DEPARTMENTS.includes(r.department)) {
      counts[r.department] = (counts[r.department] || 0) + 1
      total += 1
    }
  })
  if (total === 0) return {}
  const weights = {}
  Object.entries(counts).forEach(([dept, count]) => {
    weights[dept] = count / total
  })
  return weights
}

export function resolveDepartmentShares(label, eventId, registrations) {
  if (!label) return {}
  const trimmed = String(label).trim()
  const upper = trimmed.toUpperCase()

  if (DEPARTMENTS.includes(upper)) {
    return singleDeptWeights(upper)
  }

  for (const dept of DEPARTMENTS) {
    if (new RegExp(`^${dept}([^A-Z]|$)`).test(upper)) {
      return singleDeptWeights(dept)
    }
  }

  const inEvent = registrations.filter((r) => r.event_id === eventId)

  const byCode = inEvent.filter(
    (r) => r.team_code && r.team_code.toUpperCase() === upper
  )
  if (byCode.length > 0) return weightsFromRegistrations(byCode)

  const byTeamName = inEvent.filter(
    (r) => r.team_name && r.team_name.trim().toUpperCase() === upper
  )
  if (byTeamName.length > 0) return weightsFromRegistrations(byTeamName)

  const byStudent = inEvent.filter((r) => r.student_name && r.student_name.trim() === trimmed)
  if (byStudent.length > 0) {
    return singleDeptWeights(byStudent[0].department)
  }

  return {}
}

function primaryDepartment(weights) {
  const entries = Object.entries(weights)
  if (entries.length === 0) return null
  entries.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  return entries[0][0]
}

export function distributeIntegerPoints(weights, totalPoints) {
  const result = {}
  const entries = Object.entries(weights).filter(
    ([dept, w]) => DEPARTMENTS.includes(dept) && w > 0
  )
  const weightSum = entries.reduce((sum, [, w]) => sum + w, 0)
  if (entries.length === 0 || weightSum <= 0 || totalPoints <= 0) return result

  const shares = entries.map(([dept, w]) => {
    const exact = (w / weightSum) * totalPoints
    const base = Math.floor(exact)
    return { dept, base, remainder: exact - base }
  })

  let remaining = totalPoints - shares.reduce((sum, s) => sum + s.base, 0)
  shares.sort((a, b) => b.remainder - a.remainder || a.dept.localeCompare(b.dept))
  for (let i = 0; i < shares.length && remaining > 0; i += 1, remaining -= 1) {
    shares[i].base += 1
  }

  shares.forEach((s) => {
    result[s.dept] = s.base
  })
  return result
}

export function computeLeaderboard(registrations, matches) {
  const table = {}
  DEPARTMENTS.forEach((dept) => {
    table[dept] = {
      department: dept,
      wins: 0,
      draws: 0,
      losses: 0,
      registrationCount: 0,
      verifiedCount: 0,
      matchPoints: 0,
      participationPoints: 0,
      totalPoints: 0,
    }
  })

  registrations.forEach((r) => {
    if (table[r.department]) {
      table[r.department].registrationCount += 1
      if (r.attendance_verified) table[r.department].verifiedCount += 1
      table[r.department].participationPoints += POINTS_SYSTEM.VERIFIED_STUDENT
    }
  })

  matches
    .filter((m) => m.status === 'Completed')
    .forEach((match) => {
      const weightsA = resolveDepartmentShares(match.team_a, match.event_id, registrations)
      const weightsB = resolveDepartmentShares(match.team_b, match.event_id, registrations)
      const deptsA = Object.keys(weightsA)
      const deptsB = Object.keys(weightsB)

      if (match.winner && match.winner !== 'Draw') {
        let winnerWeights
        let loserWeights = {}
        if (match.winner === match.team_a) {
          winnerWeights = weightsA
          loserWeights = weightsB
        } else if (match.winner === match.team_b) {
          winnerWeights = weightsB
          loserWeights = weightsA
        } else {
          winnerWeights = resolveDepartmentShares(match.winner, match.event_id, registrations)
        }

        const winPoints = distributeIntegerPoints(winnerWeights, POINTS_SYSTEM.WIN)
        Object.entries(winPoints).forEach(([dept, pts]) => {
          table[dept].matchPoints += pts
        })

        const winnerPrimary = primaryDepartment(winnerWeights)
        if (winnerPrimary) table[winnerPrimary].wins += 1
        const loserPrimary = primaryDepartment(loserWeights)
        if (loserPrimary && loserPrimary !== winnerPrimary) table[loserPrimary].losses += 1
        return
      }

      if (deptsA.length === 0 && deptsB.length === 0) return

      const isSameSingleDept =
        deptsA.length === 1 && deptsB.length === 1 && deptsA[0] === deptsB[0]

      if (isSameSingleDept) {
        const dept = deptsA[0]
        table[dept].draws += 1
        table[dept].matchPoints += POINTS_SYSTEM.DRAW
        return
      }

      const aPoints = distributeIntegerPoints(weightsA, POINTS_SYSTEM.DRAW)
      const bPoints = distributeIntegerPoints(weightsB, POINTS_SYSTEM.DRAW)
      Object.entries(aPoints).forEach(([dept, pts]) => {
        table[dept].matchPoints += pts
      })
      Object.entries(bPoints).forEach(([dept, pts]) => {
        table[dept].matchPoints += pts
      })

      const credited = new Set([primaryDepartment(weightsA), primaryDepartment(weightsB)].filter(Boolean))
      credited.forEach((dept) => {
        table[dept].draws += 1
      })
    })

  const rows = Object.values(table)
  rows.forEach((row) => {
    row.totalPoints = row.matchPoints + row.participationPoints
  })

  rows.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints
    if (b.wins !== a.wins) return b.wins - a.wins
    return b.verifiedCount - a.verifiedCount
  })

  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }))
}
