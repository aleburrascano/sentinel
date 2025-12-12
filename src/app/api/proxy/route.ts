import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: Request) {
const { searchParams } = new URL(request.url)
const id = searchParams.get('id')
const refresh = searchParams.get('refresh')

if (!id) {
return NextResponse.json({ error: 'Missing camera ID' }, { status: 400 })
}

const upstreamUrl = `https://www.quebec511.info/Carte/Fenetres/camera.ashx?id=${id}&format=mp4&t=${refresh || Date.now()}`

try {
const response = await fetch(upstreamUrl, {
cache: 'no-store',
headers: {
'User-Agent': 'Mozilla/5.0' // Some servers require user-agent
}
})

if (!response.ok) throw new Error(`HTTP ${response.status}`)

return new NextResponse(response.body, {
headers: {
'Access-Control-Allow-Origin': '*',
'Cache-Control': 'no-store, max-age=0',
'Content-Type': 'video/mp4',
'CDN-Cache-Control': 'no-store'
}
})
} catch (error) {
console.error('Proxy error:', error)
return NextResponse.json(
{ error: 'Video fetch failed', details: String(error) },
{ status: 502 }
)
}
}
