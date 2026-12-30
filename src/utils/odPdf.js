import { formatDateTime, getEventDurationMinutes } from '@/utils/helpers'

export function slugifyForFilename(value) {
  return String(value || 'slip')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export async function createQrDataUrl(value) {
  const QRCode = (await import('qrcode')).default
  return QRCode.toDataURL(value, {
    margin: 1,
    width: 320,
    errorCorrectionLevel: 'M',
    color: { dark: '#0f172a', light: '#ffffff' },
  })
}

export async function generateOdSlipPdf({
  registration,
  event,
  collegeName = 'COLLEGE OF ENGINEERING & TECHNOLOGY',
}) {
  const [{ jsPDF }, qrDataUrl] = await Promise.all([
    import('jspdf').then((m) => ({ jsPDF: m.jsPDF })),
    createQrDataUrl(`CAMPUSPLAY|${registration.roll_no}|${event.id}`),
  ])

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  const verified = Boolean(registration.attendance_verified)
  const typeLabel = registration.is_free_agent
    ? 'Free Agent'
    : event.team_size > 1
      ? `Team Member (${registration.team_name || 'Team'})`
      : 'Individual / Solo'
  const duration = getEventDurationMinutes(event)

  doc.setDrawColor(15, 23, 42)
  doc.setLineWidth(0.8)
  doc.roundedRect(10, 10, 190, 277, 4, 4)

  doc.setFillColor(5, 150, 105)
  doc.rect(10, 10, 190, 35, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text(collegeName, 105, 21, { align: 'center', maxWidth: 176 })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.text('Department of Physical Education & Sports - Inter-Departmental Championship', 105, 28, {
    align: 'center',
    maxWidth: 176,
  })

  doc.setFillColor(236, 253, 245)
  doc.roundedRect(55, 33, 100, 8, 3, 3, 'F')
  doc.setTextColor(6, 95, 70)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.text('CAMPUSPLAY OFFICIAL DIGITAL SLIP', 105, 38.3, { align: 'center' })

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('ON-DUTY (OD) LEAVE APPROVAL SLIP', 105, 56, { align: 'center' })

  const drawField = (label, value, x, y, width) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(label.toUpperCase(), x, y)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(15, 23, 42)
    const lines = doc.splitTextToSize(String(value ?? '-'), width)
    doc.text(lines, x, y + 5.5)

    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.3)
    doc.line(x, y + 5.5 + lines.length * 5, x + width, y + 5.5 + lines.length * 5)
    return lines.length * 5
  }

  let y = 67
  const drawRow = (l1, v1, l2, v2) => {
    const h1 = drawField(l1, v1, 18, y, 82)
    const h2 = drawField(l2, v2, 108, y, 84)
    y += Math.max(h1, h2) + 11
  }

  drawRow('Student Name', registration.student_name, 'Roll Number', registration.roll_no)
  drawRow('Department', registration.department, 'Participation Type', typeLabel)
  drawRow('Sport / Event', `${event.title} (${event.sport_type})`, 'Venue', event.venue)
  drawRow(
    'Event Date & Time',
    `${formatDateTime(event.event_date)} (${duration} min)`,
    'Team Join Code',
    registration.team_code || 'N/A'
  )

  y += 2
  if (verified) {
    doc.setFillColor(236, 253, 245)
    doc.setDrawColor(16, 185, 129)
  } else {
    doc.setFillColor(255, 251, 235)
    doc.setDrawColor(245, 158, 11)
  }
  doc.setLineWidth(0.6)
  doc.roundedRect(18, y, 174, 12, 2.5, 2.5, 'FD')
  doc.setTextColor(verified ? 6 : 146, verified ? 95 : 64, verified ? 70 : 14)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text(
    `Attendance Verification Status: ${verified ? 'VERIFIED AT GROUND' : 'PENDING GROUND VERIFICATION'}`,
    105,
    y + 7.8,
    { align: 'center' }
  )

  y += 19
  doc.addImage(qrDataUrl, 'PNG', 18, y, 34, 34)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(15, 23, 42)
  doc.text('Gate Check-in QR', 35, y + 39, { align: 'center' })
  doc.setFont('courier', 'normal')
  doc.text(registration.roll_no, 35, y + 43.5, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(55, 65, 81)
  const note = [
    `This slip certifies that ${registration.student_name} (${registration.roll_no}, Dept: ${registration.department}) is representing their department in the official college sporting event listed above.`,
    `They are permitted to participate during academic hours on ${formatDateTime(event.event_date)} subject to ground check-in verification by the event coordinator.`,
    `Gear Status: ${registration.gear_item ? `${registration.gear_item} (${registration.gear_returned ? 'Returned' : 'Issued / Pending Return'})` : 'Not assigned'}. This document is system-generated from CampusPlay.`,
  ]
  doc.text(doc.splitTextToSize(note.join(' '), 134), 58, y + 5)

  const sigY = Math.max(y + 56, 246)
  const sigXs = [42, 105, 168]
  const labels = ['Student Signature', 'Sports Coordinator', 'Dean / HOD Approval']
  sigXs.forEach((sx, i) => {
    doc.setDrawColor(15, 23, 42)
    doc.setLineWidth(0.4)
    doc.line(sx - 26, sigY, sx + 26, sigY)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(15, 23, 42)
    doc.text(labels[i], sx, sigY + 5, { align: 'center' })
  })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(107, 114, 128)
  doc.text(
    `Generated on ${formatDateTime(new Date().toISOString())} | CampusPlay Digital Records`,
    105,
    279,
    { align: 'center' }
  )

  const filename = `CampusPlay-OD-Slip-${registration.roll_no}-${slugifyForFilename(event.sport_type)}.pdf`
  doc.save(filename)
  return filename
}
