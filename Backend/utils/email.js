import { Resend } from "resend";
import nodemailer from "nodemailer";

let transport = null;
let resendClient = null;
let resendApiKey = null;

const getTransport = () => {
    if (!transport) {
        const port = Number(process.env.SMTP_PORT) || 587;
        transport = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port,
            // Port 465 uses TLS from the start; other ports upgrade with STARTTLS
            secure: port === 465,
            auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
        });
    }
    return transport;
};

const getResend = () => {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new Error("RESEND_API_KEY is not set");
    if (!resendClient || resendApiKey !== apiKey) {
        resendClient = new Resend(apiKey);
        resendApiKey = apiKey;
    }
    return resendClient;
};

// The storefront's address, used to build links in emails
export const storeUrl = () => (process.env.STORE_URL || "http://localhost:5173").replace(/\/+$/, "");

export const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

// A short email with one button. `lines` are plain text paragraphs.
export const layout = ({ heading, lines, buttonText, link, footer }) => {
    const text = [heading, "", ...lines, "", `${buttonText}: ${link}`, "", footer].join("\n");
    const html = `
<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#333">
  <h2 style="font-weight:normal">${escapeHtml(heading)}</h2>
  ${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("\n  ")}
  <p style="margin:28px 0"><a href="${escapeHtml(link)}" style="background:#000;color:#fff;padding:12px 24px;text-decoration:none">${escapeHtml(buttonText)}</a></p>
  <p style="font-size:12px;color:#888">${escapeHtml(footer)}</p>
</div>`;
    return { text, html };
};

export const sendEmail = async ({ to, subject, text, html }) => {
    if (process.env.RESEND_API_KEY) {
        const from = process.env.EMAIL_FROM?.trim();
        if (!from) throw new Error("EMAIL_FROM is required when RESEND_API_KEY is set");

        const { data, error } = await getResend().emails.send({ from, to, subject, text, html });
        if (error) throw new Error(`Resend could not send the email: ${error.message}`);
        return data;
    }

    if (process.env.SMTP_HOST) {
        return getTransport().sendMail({
            from: process.env.EMAIL_FROM || process.env.MAIL_FROM || process.env.SMTP_USER,
            to,
            subject,
            text,
            html,
        });
    }

    if (process.env.NODE_ENV === "test") {
        return;
    }

    throw new Error("Email is not configured. Set RESEND_API_KEY and EMAIL_FROM, or configure SMTP.");
};

export const sendPasswordResetEmail = (user, token) =>
    sendEmail({
        to: user.email,
        subject: "Reset your password",
        ...layout({
            heading: `Hi ${user.name},`,
            lines: [
                "Someone asked to reset the password for your account.",
                "The link below works once and expires in 1 hour.",
            ],
            buttonText: "Choose a new password",
            link: `${storeUrl()}/reset-password/${token}`,
            footer: "If you didn't ask for this, ignore this email; your password stays the same.",
        }),
    });

export const sendVerificationEmail = (user, token) =>
    sendEmail({
        to: user.email,
        subject: "Confirm your email",
        ...layout({
            heading: `Welcome, ${user.name}!`,
            lines: ["Confirm your email address so you can place orders.", "The link expires in 24 hours."],
            buttonText: "Confirm my email",
            link: `${storeUrl()}/verify-email/${token}`,
            footer: "If you didn't create an account, ignore this email.",
        }),
    });
