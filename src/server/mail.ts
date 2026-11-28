import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/env";

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    if (!env.SMTP_HOST) throw new Error("SMTP_HOST n'est pas configuré : impossible d'envoyer un email");
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
    });
  }
  return transporter;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendMail(message: MailMessage) {
  await getTransporter().sendMail({ from: env.MAIL_FROM, ...message });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Gabarit d'email aux couleurs de l'unité (bleu #1B3A8F / rouge #C8102E). */
export function renderEmail({
  title,
  paragraphs,
  cta,
}: {
  title: string;
  paragraphs: string[];
  cta?: { label: string; url: string };
}) {
  const text = [
    title,
    "",
    ...paragraphs,
    ...(cta ? ["", `${cta.label} : ${cta.url}`] : []),
    "",
    "— Caisse TE018 · Les Scouts de Châtelineau",
  ].join("\n");
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#F5F6F8;font-family:Inter,Arial,sans-serif;color:#161B26">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F6F8;padding:24px 0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E1E4EA">
<tr><td style="background:#1B3A8F;padding:24px;color:#FFFFFF;font-weight:800;font-size:20px">Les Scouts de Châtelineau · TE018</td></tr>
<tr><td style="height:6px;background:#C8102E;line-height:6px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:28px 24px">
<h1 style="margin:0 0 16px;font-size:22px">${escapeHtml(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.5;color:#3B4456">${escapeHtml(p)}</p>`).join("")}
${cta ? `<p style="margin:24px 0"><a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#2647B5;color:#FFFFFF;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:14px">${escapeHtml(cta.label)}</a></p><p style="font-size:13px;color:#5B6372;word-break:break-all">${escapeHtml(cta.url)}</p>` : ""}
</td></tr>
<tr><td style="padding:16px 24px;background:#F5F6F8;color:#5B6372;font-size:12px">Caisse & cartes NFC · espace animateurs</td></tr>
</table></td></tr></table></body></html>`;
  return { text, html };
}

export async function sendPasswordResetEmail({ to, name, url }: { to: string; name: string; url: string }) {
  const { text, html } = renderEmail({
    title: "Réinitialisation du mot de passe",
    paragraphs: [
      `Bonjour ${name || "animateur"},`,
      "Une demande de réinitialisation du mot de passe de la caisse TE018 a été faite. Le lien ci-dessous est valable une heure et ne peut servir qu'une seule fois.",
      "Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet email : votre mot de passe actuel reste valable.",
    ],
    cta: { label: "Choisir un nouveau mot de passe", url },
  });
  await sendMail({ to, subject: "Caisse TE018 — réinitialisation du mot de passe", text, html });
}
