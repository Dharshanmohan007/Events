const HEADERS = ['Date', 'Name', 'Room No', 'Department', 'In time', 'Out time']

const hasValue = (value) => value !== undefined && value !== null && value !== ''

const displayValue = (value) => {
    if (!hasValue(value)) return ''
    if (Array.isArray(value)) return value.map(displayValue).filter(Boolean).join(', ')
    if (typeof value === 'object') return value.name || value.roomNumber || value.value || ''
    return String(value)
}

const formatDateTime = (value) => {
    if (!hasValue(value)) return ''
    const date = new Date(value)
    return Number.isNaN(date.getTime())
        ? displayValue(value)
        : date.toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const rowsFromReport = (data) => {
    const rows = []
    ;(Array.isArray(data) ? data : []).forEach((group) => {
        ;(Array.isArray(group?.events) ? group.events : []).forEach((event) => {
            const details = Array.isArray(event?.accommodationDetails) ? event.accommodationDetails : []
            details.forEach((detail) => {
                const guests = Array.isArray(detail?.guests) ? detail.guests : []
                const rooms = Array.isArray(detail?.roomSelections) ? detail.roomSelections : []
                const rowCount = Math.max(guests.length, rooms.length, 1)

                for (let index = 0; index < rowCount; index += 1) {
                    rows.push([
                        displayValue(group?.date),
                        displayValue(guests[index]?.name),
                        displayValue(rooms[index]?.roomNumber),
                        displayValue(event?.organizingDepartment),
                        formatDateTime(detail?.checkInDateTime),
                        formatDateTime(detail?.checkOutDateTime),
                    ])
                }
            })
        })
    })
    return rows
}

const xmlEscape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
}[character]))

const excelCell = (value, style = '') =>
    `<Cell${style ? ` ss:StyleID="${style}"` : ''}><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`

export const generateAccommodationConsolidatedReportExcel = ({ data, fromDate, toDate }) => {
    const rows = rowsFromReport(data)
    const reportRows = [
        `<Row>${excelCell('Accommodation Consolidated Report', 'Title')}</Row>`,
        `<Row>${excelCell(`Date range: ${fromDate} to ${toDate}`)}</Row>`,
        `<Row>${excelCell(`Generated: ${new Date().toLocaleDateString('en-IN')}`)}</Row>`,
        '<Row/>',
        `<Row>${HEADERS.map((header) => excelCell(header, 'Header')).join('')}</Row>`,
        ...(rows.length ? rows : [['', 'No accommodation requests found', '', '', '', '']])
            .map((row) => `<Row>${row.map((value) => excelCell(value)).join('')}</Row>`),
    ].join('')
    const workbook = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="Title"><Font ss:Bold="1" ss:Size="16"/></Style><Style ss:ID="Header"><Font ss:Bold="1"/><Interior ss:Color="#E8E2F6" ss:Pattern="Solid"/></Style></Styles><Worksheet ss:Name="Accommodation Report"><Table>${reportRows}</Table></Worksheet></Workbook>`
    const blob = new Blob([workbook], { type: 'application/vnd.ms-excel;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `accommodation-consolidated-report-${fromDate}-to-${toDate}.xls`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
}
