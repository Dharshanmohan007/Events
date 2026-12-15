const TABLE_HEADERS = ['Date', 'Department', 'Breakfast', 'Lunch', 'Dinner']

const isPresent = (value) => value !== undefined && value !== null && value !== ''

const firstPresent = (...values) => values.find(isPresent)

const numericValue = (value) => {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
    return null
}

const sumValues = (values) => {
    const numbers = values.map(numericValue).filter((value) => value !== null)
    return numbers.length ? numbers.reduce((total, value) => total + value, 0) : null
}

const countValue = (value) => {
    const direct = numericValue(value)
    if (direct !== null) return direct
    if (Array.isArray(value)) return sumValues(value.map(countValue))
    if (!value || typeof value !== 'object') return null

    const directCount = firstPresent(value.count, value.total, value.headCount, value.pax, value.value)
    if (isPresent(directCount)) return countValue(directCount)
    return sumValues(Object.values(value).map(countValue))
}

const getFoodDetails = (event) => {
    const details = event?.foodDetails
    return (Array.isArray(details) ? details : [details]).filter((item) => item && typeof item === 'object')
}

const getMealCount = (food, mealName) => {
    const mealKey = `${mealName.toLowerCase()}Count`
    const direct = countValue(food?.[mealKey] ?? food?.[mealName.toLowerCase()])
    if (direct !== null) return direct

    const matchingTypes = (Array.isArray(food?.foodTypes) ? food.foodTypes : [])
        .filter((item) => String(item?.type || '').toLowerCase().includes(mealName.toLowerCase()))
    if (!matchingTypes.length) return null

    return sumValues(matchingTypes.flatMap((item) => {
        const groups = [item.participants, item.vipGuests, item.vip, item.trainer, item.placement]
        return groups.flatMap((group) => [
            group?.vegCount ?? group?.veg ?? group?.Veg ?? group?.vegetarian,
            group?.nonVegCount ?? group?.nonVeg ?? group?.non_veg ?? group?.NonVeg ?? group?.nonVegetarian,
        ])
    }))
}

const formatDate = (value) => {
    if (!isPresent(value)) return '-'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return String(value)
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-')
}

const buildRows = (data) => {
    const dates = Array.isArray(data) ? data : []
    const groupedRows = new Map()
    dates.forEach((dateGroup) => {
        const events = Array.isArray(dateGroup?.events) ? dateGroup.events : []
        events.forEach((event) => {
            const foods = getFoodDetails(event)
            const details = foods.length ? foods : [{}]
            const mealCounts = {
                breakfast: sumValues(details.map((food) => getMealCount(food, 'Breakfast'))),
                lunch: sumValues(details.map((food) => getMealCount(food, 'Lunch'))),
                dinner: sumValues(details.map((food) => getMealCount(food, 'Dinner'))),
            }
            const date = formatDate(dateGroup?.date)
            const department = firstPresent(event?.organizingDepartment, event?.department, '-') || '-'
            const key = `${date}\u0000${department}`
            const existing = groupedRows.get(key) || { date, department, ...mealCounts }
            existing.breakfast = sumValues([existing.breakfast, mealCounts.breakfast])
            existing.lunch = sumValues([existing.lunch, mealCounts.lunch])
            existing.dinner = sumValues([existing.dinner, mealCounts.dinner])
            groupedRows.set(key, existing)
        })
    })
    return [...groupedRows.values()].map(({ date, department, breakfast, lunch, dinner }) => [
        date, department, breakfast, lunch, dinner,
    ])
}

const xmlEscape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
}[character]))

const excelCell = (value, style = '') => {
    const numeric = typeof value === 'number' && Number.isFinite(value)
    return `<Cell${style ? ` ss:StyleID="${style}"` : ''}><Data ss:Type="${numeric ? 'Number' : 'String'}">${xmlEscape(isPresent(value) ? value : '-')}</Data></Cell>`
}

export const generateFoodConsolidatedReportExcel = ({ data, fromDate, toDate }) => {
    const rows = buildRows(data)
    const tableRows = rows.length ? rows : [['-', 'No food requests found', '', '', '']]
    const reportRows = [
        `<Row>${excelCell('Food Consolidated Report', 'Title')}</Row>`,
        `<Row>${excelCell(`Date range: ${formatDate(fromDate)} to ${formatDate(toDate)}`)}</Row>`,
        `<Row>${excelCell(`Generated: ${new Date().toLocaleDateString('en-IN')}`)}</Row>`,
        '<Row/>',
        `<Row>${TABLE_HEADERS.map((header) => excelCell(header, 'Header')).join('')}</Row>`,
        ...tableRows.map((row) => `<Row>${row.map((value, index) => excelCell(value, index >= 2 && typeof value === 'number' ? 'Number' : '')).join('')}</Row>`),
    ].join('')
    const workbook = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="Title"><Font ss:Bold="1" ss:Size="16"/></Style><Style ss:ID="Header"><Font ss:Bold="1"/><Interior ss:Color="#E8E2F6" ss:Pattern="Solid"/></Style><Style ss:ID="Number"><NumberFormat ss:Format="0"/></Style></Styles><Worksheet ss:Name="Food Report"><Table>${reportRows}</Table></Worksheet></Workbook>`
    const blob = new Blob([workbook], { type: 'application/vnd.ms-excel;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const safeFrom = String(fromDate).replace(/[^0-9-]/g, '')
    const safeTo = String(toDate).replace(/[^0-9-]/g, '')
    link.download = `food-consolidated-report-${safeFrom}-to-${safeTo}.xls`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
}
