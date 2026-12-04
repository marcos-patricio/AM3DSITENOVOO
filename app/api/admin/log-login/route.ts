import { readBoundedJson } from '@/lib/request-body';
import { createSupabaseAdminClient } from '@/lib/supabase-server';
import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, sanitizeInput, validateLogLoginPayload } from '@/lib/security';

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);

    // Rate Limiting: Max 10 attempts per minute to prevent log table flooding
    const rateCheck = checkRateLimit(`login-log:${ip}`, 10, 60000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many requests' },
        { status: 429 }
      );
    }

    let rawBody;
    try {
      rawBody = await readBoundedJson(request, 8192);
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid payload' },
        { status: 400 }
      );
    }

    const validation = validateLogLoginPayload(rawBody);
    if (!validation.valid) {
      return NextResponse.json(
        { success: false, error: validation.error || 'Validation failed' },
        { status: 400 }
      );
    }

    const { email } = validation;

    const supabase = createSupabaseAdminClient();
    if (!supabase) return NextResponse.json({ success: false }, { status: 503 });

    // Public submissions cannot claim an authenticated successful login and do
    // not retain raw network identifiers. Successful OAuth is logged server-side.

    const { error } = await supabase
      .from('login_logs')
      .insert({
        email: sanitizeInput(email, 120),
        success: false,
        ip_address: 'redacted',
        user_agent: 'Public login form',
      });

    if (error) {
      console.error('Database log error:', error.message);
      return NextResponse.json({ success: false }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error logging login attempt:', error);
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
