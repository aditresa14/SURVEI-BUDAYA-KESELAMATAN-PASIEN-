import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function cleanEnvValue(value: string | undefined): string | undefined {
  if (!value) return undefined;
  let cleaned = value.trim().replace(/^['"]|['"]$/g, '').trim();
  if (cleaned.toLowerCase() === 'smpt.gmail.com') {
    return 'smtp.gmail.com';
  }
  return cleaned;
}

const ALLOWED_HOSTS = new Set([
  'surveibudayakeselamatanpasien.com',
  'www.surveibudayakeselamatanpasien.com',
  'localhost',
  '127.0.0.1'
]);

function isAllowedOrigin(origin: string | null, reqHost: string | null): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    const hostNoPort = parsed.hostname.toLowerCase();
    const reqHostNoPort = (reqHost || '').split(':')[0].toLowerCase();
    if (reqHostNoPort && hostNoPort === reqHostNoPort) return true;
    if (ALLOWED_HOSTS.has(hostNoPort)) return true;
    if (hostNoPort.endsWith('.vercel.app') && hostNoPort.includes('survei-budaya-keselamatan-pasien')) return true;
  } catch {
    return false;
  }
  return false;
}

function buildCorsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin');
  const reqHost = req.headers.get('host');
  const allowOrigin = isAllowedOrigin(origin, reqHost) ? (origin as string) : '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-ahrq-mail-client',
    'Vary': 'Origin',
  };
  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin;
  }
  return headers;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: buildCorsHeaders(req),
  });
}

export async function POST(req: NextRequest) {
  const corsHeaders = buildCorsHeaders(req);
  try {
    const secFetchSite = (req.headers.get('sec-fetch-site') || '').toLowerCase();
    const reqHost = req.headers.get('host');
    const origin = req.headers.get('origin');
    const referer = req.headers.get('referer');
    const mailClientHeader = (req.headers.get('x-ahrq-mail-client') || '').trim();

    if (
      secFetchSite === 'cross-site' ||
      (origin && !isAllowedOrigin(origin, reqHost)) ||
      (referer && !isAllowedOrigin(referer, reqHost)) ||
      mailClientHeader !== 'system'
    ) {
      return NextResponse.json(
        { success: false, error: "Akses pengiriman email ditolak." },
        { status: 403, headers: corsHeaders }
      );
    }

    let bodyData: any = {};
    try {
      bodyData = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON format in request body." },
        { status: 400, headers: corsHeaders }
      );
    }

    const { to, subject, body, html } = bodyData;
    const cleanTo = typeof to === 'string' ? to.replace(/[\r\n]/g, '').trim() : '';
    const cleanSubject = typeof subject === 'string'
      ? subject.replace(/[\r\n]/g, ' ').trim().slice(0, 250)
      : 'Notifikasi Sistem AHRQ SOPS 2.0';
    const cleanBody = typeof body === 'string' ? body.slice(0, 20000) : '';

    if (!cleanTo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTo)) {
      return NextResponse.json(
        { success: false, error: "Alamat email penerima (to) tidak valid." },
        { status: 400, headers: corsHeaders }
      );
    }

    const host = cleanEnvValue(process.env.SMTP_HOST);
    const smtpPortRaw = cleanEnvValue(process.env.SMTP_PORT);
    const port = parseInt(smtpPortRaw || "587", 10);
    const user = cleanEnvValue(process.env.SMTP_USER);
    const pass = cleanEnvValue(process.env.SMTP_PASS);
    const fromName = cleanEnvValue(process.env.SMTP_FROM_NAME) || "Sistem Survei AHRQ SOPS 2.0";

    if (!host || !user || !pass) {
      console.log(`[Email Log - SMTP Not Configured]\nKe: ${cleanTo}\nSubjek: ${cleanSubject}\nIsi:\n${cleanBody}\n--------------------`);
      return NextResponse.json(
        { 
          success: true, 
          message: "Email dicatat dalam database (SMTP belum dikonfigurasi di variabel lingkungan).",
          smtpConfigured: false
        },
        { status: 200, headers: corsHeaders }
      );
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false
      }
    });

    const mailOptions: any = {
      from: `"${fromName}" <${user}>`,
      to: cleanTo,
      subject: cleanSubject || "Notifikasi Sistem AHRQ SOPS 2.0",
      text: cleanBody,
    };

    if (html && typeof html === 'string') {
      mailOptions.html = html.slice(0, 50000);
    }

    const info = await transporter.sendMail(mailOptions);
    console.log(`[Email Sent] MessageId: ${info.messageId} to ${cleanTo}`);

    return NextResponse.json(
      { 
        success: true, 
        message: "Email berhasil dikirim melalui SMTP.", 
        messageId: info.messageId,
        smtpConfigured: true 
      },
      { status: 200, headers: corsHeaders }
    );
  } catch (error: any) {
    console.error("Error pada rute send-email:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengirim email." },
      { status: 500, headers: corsHeaders }
    );
  }
}
