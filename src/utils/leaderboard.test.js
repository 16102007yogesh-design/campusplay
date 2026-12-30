import { describe, it, expect } from 'vitest'
import { computeLeaderboard, distributeIntegerPoints, resolveDepartmentShares } from '@/utils/leaderboard'
import { DEPARTMENTS, POINTS_SYSTEM } from '@/config/constants'

const EVENT_ID = '11111111-1111-1111-1111-111111111101'

const registrations = [
  { event_id: EVENT_ID, roll_no: '23CSE101', student_name: 'Aarav', department: 'CSE', team_name: 'Tigers', team_code: 'TGR-01', attendance_verified: true },
  { event_id: EVENT_ID, roll_no: '23CSE102', student_name: 'Bhavana', department: 'CSE', team_name: 'Tigers', team_code: 'TGR-01', attendance_verified: false },
  { event_id: EVENT_ID, roll_no: '23ECE101', student_name: 'Charan', department: 'ECE', team_name: 'Tigers', team_code: 'TGR-01', attendance_verified: true },
  { event_id: EVENT_ID, roll_no: '23IT101', student_name: 'Diya', department: 'IT', team_name: null, team_code: null, attendance_verified: true },
  { event_id: 'other-event', roll_no: '99MECH1', student_name: 'Other Event Member', department: 'MECH', team_name: 'Tigers', team_code: 'TGR-01', attendance_verified: true },
]

function matchResult(board, dept) {
  return board.find((r) => r.department === dept)
}

describe('resolveDepartmentShares', () => {
  it('resolves exact department codes and department-prefixed names first', () => {
    expect(resolveDepartmentShares('ece', EVENT_ID, registrations)).toEqual({ ECE: 1 })
    expect(resolveDepartmentShares('CSE Titans', EVENT_ID, registrations)).toEqual({ CSE: 1 })
    expect(resolveDepartmentShares('MECH-4', EVENT_ID, registrations)).toEqual({ MECH: 1 })
  })

  it('resolves team code, team name, and student name proportions within the event only', () => {
    const byCode = resolveDepartmentShares('tgr-01', EVENT_ID, registrations)
    expect(byCode.CSE).toBeCloseTo(2 / 3)
    expect(byCode.ECE).toBeCloseTo(1 / 3)
    expect(byCode.MECH).toBeUndefined()

    const byName = resolveDepartmentShares('tigers', EVENT_ID, registrations)
    expect(byName).toEqual(byCode)

    expect(resolveDepartmentShares('Diya', EVENT_ID, registrations)).toEqual({ IT: 1 })
    expect(resolveDepartmentShares('Unknown Squad', EVENT_ID, registrations)).toEqual({})
  })
})

describe('distributeIntegerPoints', () => {
  it('splits points into exact integers summing to the total', () => {
    const twoThirds = distributeIntegerPoints({ CSE: 2 / 3, ECE: 1 / 3 }, POINTS_SYSTEM.WIN)
    expect(twoThirds).toEqual({ CSE: 7, ECE: 3 })

    const threeWay = distributeIntegerPoints({ CSE: 1, ECE: 1, IT: 1 }, 10)
    expect(Object.values(threeWay).reduce((a, b) => a + b, 0)).toBe(10)
    expect(distributeIntegerPoints({}, 10)).toEqual({})
  })
})

describe('computeLeaderboard', () => {
  it('awards participation points and ignores non-completed matches', () => {
    const board = computeLeaderboard(registrations, [
      { event_id: EVENT_ID, team_a: 'CSE', team_b: 'ECE', status: 'Live', winner: 'CSE' },
    ])
    DEPARTMENTS.forEach((dept) => {
      expect(matchResult(board, dept).matchPoints).toBe(0)
    })
    expect(matchResult(board, 'CSE').participationPoints).toBe(4)
    expect(matchResult(board, 'CSE').verifiedCount).toBe(1)
  })

  it('splits mixed-team win points proportionally to team members (prefix-first opponent)', () => {
    const board = computeLeaderboard(registrations, [
      { event_id: EVENT_ID, team_a: 'TGR-01', team_b: 'ECE Lions', status: 'Completed', winner: 'TGR-01' },
    ])
    expect(matchResult(board, 'CSE').matchPoints).toBe(7)
    expect(matchResult(board, 'ECE').matchPoints).toBe(3)
    expect(matchResult(board, 'CSE').wins).toBe(1)
  })

  it('credits pure dept win / loser loss cleanly', () => {
    const board = computeLeaderboard(registrations, [
      { event_id: EVENT_ID, team_a: 'CSE Titans', team_b: 'ECE Lions', status: 'Completed', winner: 'CSE Titans' },
    ])
    expect(matchResult(board, 'CSE').matchPoints).toBe(10)
    expect(matchResult(board, 'ECE').matchPoints).toBe(0)
    expect(matchResult(board, 'CSE').wins).toBe(1)
    expect(matchResult(board, 'ECE').losses).toBe(1)
  })

  it('does not double-count a same-department draw', () => {
    const board = computeLeaderboard(registrations, [
      { event_id: EVENT_ID, team_a: 'CSE', team_b: 'CSE Falcons', status: 'Completed', winner: 'Draw' },
    ])
    expect(matchResult(board, 'CSE').draws).toBe(1)
    expect(matchResult(board, 'CSE').matchPoints).toBe(POINTS_SYSTEM.DRAW)
    expect(matchResult(board, 'CSE').losses).toBe(0)
  })

  it('awards draw points to each side of a cross-department draw', () => {
    const board = computeLeaderboard(registrations, [
      { event_id: EVENT_ID, team_a: 'CSE', team_b: 'ECE', status: 'Completed', winner: 'Draw' },
    ])
    expect(matchResult(board, 'CSE').matchPoints).toBe(POINTS_SYSTEM.DRAW)
    expect(matchResult(board, 'ECE').matchPoints).toBe(POINTS_SYSTEM.DRAW)
    expect(matchResult(board, 'CSE').draws).toBe(1)
    expect(matchResult(board, 'ECE').draws).toBe(1)
  })

  it('ignores unresolvable labels instead of awarding phantom points', () => {
    const board = computeLeaderboard(registrations, [
      { event_id: EVENT_ID, team_a: 'Unknown FC', team_b: 'Mystery XI', status: 'Completed', winner: 'Draw' },
      { event_id: EVENT_ID, team_a: 'Unknown FC', team_b: 'Mystery XI', status: 'Completed', winner: 'Unknown FC' },
    ])
    DEPARTMENTS.forEach((dept) => {
      const row = matchResult(board, dept)
      expect(row.matchPoints).toBe(0)
      expect(row.wins).toBe(0)
      expect(row.draws).toBe(0)
      expect(row.losses).toBe(0)
    })
  })

  it('never produces negative totals and ranks highest points first', () => {
    const board = computeLeaderboard(registrations, [
      { event_id: EVENT_ID, team_a: 'CSE', team_b: 'ECE', status: 'Completed', winner: 'ECE' },
    ])
    board.forEach((row) => expect(row.totalPoints).toBeGreaterThanOrEqual(0))
    for (let i = 1; i < board.length; i += 1) {
      expect(board[i - 1].totalPoints).toBeGreaterThanOrEqual(board[i].totalPoints)
    }
  })
})
