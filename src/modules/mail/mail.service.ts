import { Injectable, Logger } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { ConfigService } from '@nestjs/config';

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
    const appName = this.configService.get<string>('APP_NAME') ?? 'Sistema';
    const url = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;

    try {
      await this.mailerService.sendMail({
        to: correo,
        subject: `Recuperación de contraseña - ${appName}`,
        html: this.plantillaRecuperacion(
          escaparHtml(url),
          escaparHtml(nombres ?? ''),
          escaparHtml(appName),
        ),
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
    const appName = this.configService.get<string>('APP_NAME') ?? 'Sistema';
    try {
      await this.mailerService.sendMail({
        to: correo,
        subject: `Tu código de verificación: ${codigo} - ${appName}`,
        html: this.plantillaCodigo(
          escaparHtml(codigo),
          escaparHtml(nombres ?? ''),
          escaparHtml(appName),
        ),
      });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar el código de verificación a ${correo}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  private plantillaCodigo(
    codigo: string,
    nombres: string,
    appName: string,
  ): string {
    return `
    <div style="font-family: Arial, Helvetica, sans-serif; background-color: #F8FAFC; padding: 32px 16px;">
      <div style="max-width: 480px; margin: 0 auto; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #E5E7EB;">
        <div style="background-color: #2E7D32; padding: 28px 32px;">
          <h1 style="margin: 0; color: #FFFFFF; font-size: 20px; letter-spacing: 0.5px;">${appName}</h1>
        </div>
        <div style="padding: 32px;">
          <h2 style="margin: 0 0 12px; color: #1F2937; font-size: 18px;">Hola ${nombres || 'usuario'},</h2>
          <p style="margin: 0 0 16px; color: #6B7280; font-size: 14px; line-height: 1.6;">
            Estás entrando por primera vez al sistema. Para confirmar que este correo es tuyo,
            escribe este código en la pantalla de primer ingreso:
          </p>
          <div style="text-align: center; margin: 28px 0;">
            <span style="display: inline-block; background-color: #F1F8E9; color: #1B5E20; font-size: 32px; font-weight: bold; letter-spacing: 10px; padding: 16px 28px; border-radius: 12px; border: 1px solid #C5E1A5;">${codigo}</span>
          </div>
          <p style="margin: 0 0 8px; color: #6B7280; font-size: 12px; line-height: 1.6;">
            El código vence en 15 minutos. Si no fuiste tú, ignora este correo y avisa a tu docente:
            alguien intentó entrar con tu cédula.
          </p>
        </div>
        <div style="background-color: #F8FAFC; padding: 16px 32px; border-top: 1px solid #E5E7EB;">
          <p style="margin: 0; color: #9CA3AF; font-size: 11px;">Este es un mensaje automático, por favor no respondas a este correo.</p>
        </div>
      </div>
    </div>`;
  }

  private plantillaRecuperacion(
    url: string,
    nombres: string,
    appName: string,
  ): string {
    return `
    <div style="font-family: Arial, Helvetica, sans-serif; background-color: #F8FAFC; padding: 32px 16px;">
      <div style="max-width: 480px; margin: 0 auto; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #E5E7EB;">
        <div style="background-color: #2E7D32; padding: 28px 32px;">
          <h1 style="margin: 0; color: #FFFFFF; font-size: 20px; letter-spacing: 0.5px;">${appName}</h1>
        </div>
        <div style="padding: 32px;">
          <h2 style="margin: 0 0 12px; color: #1F2937; font-size: 18px;">Hola ${nombres || 'usuario'},</h2>
          <p style="margin: 0 0 16px; color: #6B7280; font-size: 14px; line-height: 1.6;">
            Recibimos una solicitud para restablecer la contraseña de tu cuenta.
            Si fuiste tú, haz clic en el siguiente botón para continuar:
          </p>
          <div style="text-align: center; margin: 28px 0;">
            <a href="${url}"
               style="background-color: #2E7D32; color: #FFFFFF; text-decoration: none; padding: 14px 32px; border-radius: 999px; font-weight: bold; font-size: 14px; display: inline-block;">
              Restablecer contraseña
            </a>
          </div>
          <p style="margin: 0 0 8px; color: #6B7280; font-size: 12px; line-height: 1.6;">
            Este enlace es válido por 15 minutos. Si no solicitaste este cambio, puedes ignorar este correo.
          </p>
          <p style="margin: 16px 0 0; color: #9CA3AF; font-size: 11px; word-break: break-all;">
            ¿El botón no funciona? Copia y pega este enlace en tu navegador:<br/>${url}
          </p>
        </div>
        <div style="background-color: #F8FAFC; padding: 16px 32px; border-top: 1px solid #E5E7EB;">
          <p style="margin: 0; color: #9CA3AF; font-size: 11px;">Este es un mensaje automático, por favor no respondas a este correo.</p>
        </div>
      </div>
    </div>`;
  }
}
