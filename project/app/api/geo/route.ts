import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const country = (req.headers.get('x-vercel-ip-country') || '').toUpperCase()
  return NextResponse.json({
    country: country || null,
    currency: country === 'IN' ? 'INR' : country ? 'USD' : null,
  })
}
