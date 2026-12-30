import { escapeHtml, formatDateTime } from './helpers'
import { createQrDataUrl } from './odPdf'

export async function printOdSlip({
  registration,
  event,
  collegeName = 'COLLEGE OF ENGINEERING & TECHNOLOGY',
  qrDataUrl: providedQr,
}) {
  let qrDataUrl = providedQr || ''
  if (!qrDataUrl) {
    try {
      qrDataUrl = await createQrDataUrl(`CAMPUSPLAY|${registration.roll_no}|${event.id}`)
    } catch {
      qrDataUrl = ''
    }
  }

  const verified = Boolean(registration.attendance_verified)
  const typeLabel = registration.is_free_agent
    ? 'Free Agent'
    : event.team_size > 1
      ? `Team Member (${registration.team_name || 'Team'})`
      : 'Individual / Solo'

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>OD Slip - ${escapeHtml(registration.roll_no)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #111827; background: #ffffff; margin: 0; padding: 28px; }
    .sheet { max-width: 780px; margin: 0 auto; border: 2px solid #0f172a; border-radius: 14px; padding: 28px; }
    .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 20px; }
    .header h1 { margin: 0 0 4px; font-size: 22px; letter-spacing: 1px; }
    .header p { margin: 2px 0; font-size: 13px; color: #374151; }
    .badge { display: inline-block; margin-top: 8px; padding: 4px 12px; border-radius: 999px; background: #ecfdf5; color: #065f46; font-weight: 700; font-size: 12px; border: 1px solid #10b981; }
    h2 { text-align: center; font-size: 18px; letter-spacing: 0.5px; margin: 8px 0 20px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 24px; margin-bottom: 18px; }
    .field { border-bottom: 1px dashed #cbd5e1; padding-bottom: 6px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.6px; color: #64748b; font-weight: 600; }
    .value { font-size: 15px; font-weight: 600; margin-top: 3px; }
    .status-box { padding: 12px 16px; border-radius: 10px; font-weight: 700; font-size: 14px; margin: 16px 0 20px; border: 2px solid ${verified ? '#10b981' : '#f59e0b'}; background: ${verified ? '#ecfdf5' : '#fffbeb'}; color: ${verified ? '#065f46' : '#92400e'}; }
    .qr-note { display: flex; align-items: center; gap: 20px; margin-bottom: 24px; }
    .qr-box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 6px; text-align: center; min-width: 120px; }
    .qr-caption { font-size: 10px; color: #475569; margin-top: 3px; font-weight: 600; }
    .note { font-size: 12px; line-height: 1.6; color: #374151; margin: 0; }
    .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 40px; text-align: center; font-size: 12px; font-weight: 600; }
    .sig-line { border-top: 1.5px solid #0f172a; padding-top: 6px; }
    .footer { margin-top: 24px; font-size: 11px; color: #6b7280; text-align: center; }
    @media print { body { padding: 0; } .sheet { border: 2px solid #000; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <h1>${escapeHtml(collegeName)}</h1>
      <p>Department of Physical Education &amp; Sports — Inter-Departmental Championship</p>
      <div class="badge">CAMPUSPLAY OFFICIAL DIGITAL SLIP</div>
    </div>

    <h2>ON-DUTY (OD) LEAVE APPROVAL SLIP</h2>

    <div class="grid">
      <div class="field"><div class="label">Student Name</div><div class="value">${escapeHtml(registration.student_name)}</div></div>
      <div class="field"><div class="label">Roll Number</div><div class="value">${escapeHtml(registration.roll_no)}</div></div>
      <div class="field"><div class="label">Department</div><div class="value">${escapeHtml(registration.department)}</div></div>
      <div class="field"><div class="label">Participation Type</div><div class="value">${escapeHtml(typeLabel)}</div></div>
      <div class="field"><div class="label">Sport / Event</div><div class="value">${escapeHtml(event.title)} (${escapeHtml(event.sport_type)})</div></div>
      <div class="field"><div class="label">Venue</div><div class="value">${escapeHtml(event.venue)}</div></div>
      <div class="field"><div class="label">Event Date &amp; Time</div><div class="value">${escapeHtml(formatDateTime(event.event_date))}</div></div>
      <div class="field"><div class="label">Team Join Code</div><div class="value">${escapeHtml(registration.team_code || 'N/A — Solo')}</div></div>
    </div>

    <div class="status-box">
      Attendance Verification Status: ${verified ? 'VERIFIED AT GROUND ✓' : 'PENDING GROUND VERIFICATION'}
    </div>

    <div class="qr-note">
      ${qrDataUrl ? `<div class="qr-box"><img src="${qrDataUrl}" width="104" height="104" alt="Check-in QR" /><div class="qr-caption">Scan at gate to verify</div></div>` : ''}
      <p class="note">
        This slip certifies that the above-named student is representing their department in the official college sporting event listed above.
        They are permitted to participate during academic hours on ${escapeHtml(formatDateTime(event.event_date))} subject to ground check-in verification by the event coordinator.
        Gear: ${escapeHtml(registration.gear_item || 'Not assigned')}. This document is system-generated from CampusPlay.
      </p>
    </div>

    <div class="signatures">
      <div class="sig-line">Student Signature</div>
      <div class="sig-line">Sports Coordinator</div>
      <div class="sig-line">Dean / HOD Approval</div>
    </div>

    <div class="footer">Generated on ${escapeHtml(formatDateTime(new Date().toISOString()))} · CampusPlay Digital Records</div>
  </div>
</body>
</html>`

  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument || iframe.contentWindow?.document
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe)
    throw new Error('Could not prepare the print preview in this browser.')
  }

  doc.open()
  doc.write(html)
  doc.close()

  setTimeout(() => {
    iframe.contentWindow.focus()
    iframe.contentWindow.print()
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe)
    }, 60000)
  }, 250)
}
