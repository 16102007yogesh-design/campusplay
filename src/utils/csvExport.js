export function csvEscape(value) {
  const text = value === null || value === undefined ? '' : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

export const CSV_HEADERS = [
  'Student Name',
  'Roll No',
  'Department',
  'Event',
  'Team Name',
  'Team Code',
  'Entry Type',
  'Attendance Verified',
  'Gear Item',
  'Gear Issued At',
  'Gear Returned',
  'Gear Returned At',
  'Registered At',
]

export function buildRegistrationsCsv(rows, eventTitleById = {}) {
  const lines = rows.map((r) =>
    [
      r.student_name,
      r.roll_no,
      r.department,
      eventTitleById[r.event_id] || r.event_id,
      r.team_name || 'N/A',
      r.team_code || 'N/A',
      r.is_free_agent ? 'Free Agent' : r.team_name ? 'Team Member' : 'Solo',
      r.attendance_verified ? 'Yes' : 'No',
      r.gear_item || 'Not Assigned',
      r.gear_issued_at || '',
      r.gear_returned ? 'Yes' : 'No',
      r.gear_returned_at || '',
      r.created_at,
    ]
      .map(csvEscape)
      .join(',')
  )

  return `\uFEFF${CSV_HEADERS.map(csvEscape).join(',')}\r\n${lines.join('\r\n')}`
}

export function exportRegistrationsCsv(rows, eventTitleById) {
  const csv = buildRegistrationsCsv(rows, eventTitleById)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  link.href = url
  link.download = `campusplay-roster-${stamp}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
