import { Injectable, Logger } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { ConfigService } from '@nestjs/config';
import { LOGO_CID, LOGO_PNG } from './logo';

/** Escapa texto para insertarlo en HTML (nombres, nombre de la app, URL). */
const escaparHtml = (texto: string) =>
  texto.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    private mailerService: MailerService,
    private configService: ConfigService,
  ) {}

  async enviarRecuperacion(correo: string, token: string, nombres: string) {
    const frontendUrl = this.configService.get<string>('FRONTEND_URL');
    const appName = this.configService.get<string>('APP_NAME') ?? 'AgroGestión';
    const url = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;

    try {
      await this.mailerService.sendMail({
        to: correo,
        subject: `Recuperación de contraseña - ${appName}`,
        html: this.plantillaRecuperacion(
          escaparHtml(url),
          escaparHtml(nombres ?? ''),
        ),
        attachments: this.adjuntos(),
      });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar el correo de recuperación a ${correo}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  async enviarCodigoVerificacion(
    correo: string,
    codigo: string,
    nombres: string,
  ) {
    const appName = this.configService.get<string>('APP_NAME') ?? 'AgroGestión';
    try {
      await this.mailerService.sendMail({
        to: correo,
        subject: `Tu código de verificación: ${codigo} - ${appName}`,
        html: this.plantillaCodigo(
          escaparHtml(codigo),
          escaparHtml(nombres ?? ''),
        ),
        attachments: this.adjuntos(),
      });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar el código de verificación a ${correo}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  /** Logo en línea: las plantillas lo muestran con cid:LOGO_CID. */
  private adjuntos() {
    return [
      {
        filename: 'agrogestion.png',
        content: LOGO_PNG,
        cid: LOGO_CID,
        contentType: 'image/png',
        contentDisposition: 'inline' as const,
      },
    ];
  }

  /**
   * Estructura común de los correos, con la paleta de frontend-login
   * (app/globals.css). Los estilos van en línea porque los clientes de correo
   * ignoran las hojas de estilo.
   */
  private plantillaBase(titulo: string, contenido: string): string {
    return `
    <div style="font-family: Inter, 'Segoe UI', Arial, Helvetica, sans-serif; background-color: #F8F9FA; padding: 32px 16px;">
      <div style="max-width: 480px; margin: 0 auto; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #DDE5DF;">
        <div style="background-color: #1B4332; padding: 24px 32px;">
          <img src="cid:${LOGO_CID}" width="44" height="44" alt="" style="vertical-align: middle; margin-right: 12px; border: 0;"/>
          <span style="vertical-align: middle; color: #FFFFFF; font-size: 22px; font-weight: 800;">Agro<span style="color: #74C365;">Gestión</span></span>
        </div>
        <div style="padding: 32px;">
          <h1 style="margin: 0 0 12px; color: #1B1D1E; font-size: 22px; font-weight: 800; line-height: 1.3;">${titulo}</h1>
          ${contenido}
        </div>
        <div style="background-color: #F8F9FA; padding: 16px 32px; border-top: 1px solid #DDE5DF;">
          <p style="margin: 0; color: #6B746F; font-size: 11px;">Este es un mensaje automático, por favor no respondas a este correo.</p>
        </div>
      </div>
    </div>`;
  }

  private plantillaCodigo(codigo: string, nombres: string): string {
    return this.plantillaBase(
      'Confirma tu correo',
      `<p style="margin: 0; color: #5C6660; font-size: 14px; line-height: 1.6;">
            Hola ${nombres || 'usuario'}, estás entrando por primera vez al sistema. Para confirmar que
            este correo es tuyo, escribe este código en la pantalla de primer ingreso:
          </p>
          <div style="margin: 24px 0; background-color: #F8F9FA; border: 1px solid #DDE5DF; border-radius: 12px; padding: 18px 12px; text-align: center; color: #1B4332; font-size: 32px; font-weight: 800; letter-spacing: 8px;">${codigo}</div>
          <div style="background-color: #EAF5E7; border: 1px solid #CFE6C9; border-radius: 12px; padding: 12px 16px; color: #1B4332; font-size: 12px; line-height: 1.6;">
            El código vence en 15 minutos. Si no fuiste tú, ignora este correo y avisa a tu docente:
            alguien intentó entrar con tu cédula.
          </div>`,
    );
  }

  private plantillaRecuperacion(url: string, nombres: string): string {
    return this.plantillaBase(
      'Restablece tu contraseña',
      `<p style="margin: 0; color: #5C6660; font-size: 14px; line-height: 1.6;">
            Hola ${nombres || 'usuario'}, recibimos una solicitud para restablecer la contraseña de tu
            cuenta. Si fuiste tú, haz clic en el botón para continuar:
          </p>
          <a href="${url}" style="display: block; margin: 24px 0; background-color: #1B4332; color: #FFFFFF; text-align: center; text-decoration: none; padding: 15px 24px; border-radius: 12px; font-size: 14px; font-weight: 600;">Restablecer contraseña</a>
          <div style="background-color: #EAF5E7; border: 1px solid #CFE6C9; border-radius: 12px; padding: 12px 16px; color: #1B4332; font-size: 12px; line-height: 1.6;">
            Este enlace es válido por 15 minutos. Si no solicitaste este cambio, puedes ignorar este correo.
          </div>
          <p style="margin: 16px 0 0; color: #6B746F; font-size: 11px; line-height: 1.6; word-break: break-all;">
            ¿El botón no funciona? Copia y pega este enlace en tu navegador:<br/>
            <a href="${url}" style="color: #3B8A33;">${url}</a>
          </p>`,
    );
  }
}
