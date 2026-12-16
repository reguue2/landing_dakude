# DAKUDE Software

Landing corporativa en español. Astro genera la página como HTML estático; solo `POST /api/contacto` se ejecuta en el servidor. No necesita base de datos. Las fuentes y los recursos de marca se sirven desde la propia web, sin analítica ni scripts de terceros.

## Desarrollo local

Requiere Node.js 24 LTS y npm. Si usas asdf, el proyecto declara la versión en [`.tool-versions`](.tool-versions).

```bash
npm ci
npm run dev
```

Abre <http://localhost:4321>. Sin configuración SMTP la web funciona, pero el formulario indica que no puede enviar. Los dos enlaces de correo siguen disponibles.

```bash
npm run lint
npm run check
npm run build
npm start
```

`npm start` sirve el resultado de producción desde `dist/server/entry.mjs`, normalmente en el puerto 4321. Usa otro puerto o detén antes el servidor de desarrollo.

## Configurar el correo

Copia [`.env.example`](.env.example) a `.env` para probar en local. En producción, inyecta los valores desde la configuración privada del alojamiento. No subas `.env` al repositorio.

| Variable | Valor esperado |
| --- | --- |
| `SMTP_HOST` | Servidor del proveedor SMTP. |
| `SMTP_PORT` | `587` por defecto (STARTTLS obligatorio); `465` para TLS implícito. |
| `SMTP_USER`, `SMTP_PASSWORD` | Credenciales SMTP. Solo pueden faltar ambas si el relay admite envío sin autenticación bajo TLS. |
| `SMTP_FROM` | Dirección remitente autorizada por el proveedor. La dirección del visitante se usa en `Reply-To`. |
| `CONTACT_TRUST_PROXY` | `false` por defecto. Actívala solo si el servidor es inaccesible directamente y el proxy de confianza sobrescribe `X-Real-IP` con la IP real. |

El destinatario es `info@dakude.es`. Se informa de éxito solo cuando el servidor SMTP acepta el mensaje; esta confirmación no garantiza la entrega en la bandeja de entrada. La aplicación no guarda los mensajes ni registra su contenido. El correo sí se conserva en los sistemas SMTP y en el buzón según la configuración de los proveedores.

La protección básica incluye validación del servidor, límite de tamaño, comprobación del origen, campo trampa y ventanas de limitación y deduplicación en memoria. Son límites por proceso; si se despliega con varias réplicas, añade límites en el proxy o el alojamiento.

## Despliegue futuro

1. Elige un alojamiento con Node.js 24 que permita salida al servidor SMTP seleccionado. Un alojamiento exclusivamente estático no puede ejecutar el formulario.
2. Ejecuta `npm ci` y `npm run build` durante la compilación. Arranca el servicio con `npm start` y configura `HOST` y `PORT` según el alojamiento. Conserva `dist/` y las dependencias de producción instaladas.
3. Configura HTTPS y conserva el host y esquema públicos en el proxy. Tras conectar el dominio, comprueba los redireccionamientos al dominio canónico `https://dakude.es` y prueba el formulario desde esa URL.
4. Comprueba los dos buzones, el remitente y la recepción de un envío de prueba. Configura SPF, DKIM y DMARC según las indicaciones del proveedor y verifica que no se afecte al correo existente. Protege las vistas previas de acceso público e indexación.
5. Valida en producción la URL canónica, [el sitemap](src/pages/sitemap.xml.ts), [el archivo robots](src/pages/robots.txt.ts) y la imagen Open Graph.

No se ha publicado la web ni se ha modificado el DNS o la infraestructura.

## Contenido y recursos

- [Identidad, navegación, correos y SEO](src/content/site.ts).
- [Secciones y animaciones](src/components/) y [estilos comunes](src/styles/global.css).
- [Recursos de marca](public/brand/): isotipo oficial optimizado, variante para fondo oscuro, capas alineadas para la animación, favicon e imagen para compartir. Las ilustraciones de servicios son CSS y no representan proyectos reales.

## Información pendiente antes de publicar

No hay páginas legales de muestra ni enlaces a textos vacíos. Con datos validados, incorpora el aviso legal y la política de privacidad al pie de página y enlaza la política desde el formulario.

- **Aviso legal:** confirma quién es el titular (nombre legal o razón social), NIF, domicilio, medio de contacto y datos registrales o profesionales si aplican. Referencia: [artículo 10 de la LSSI](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758#a10).
- **Privacidad:** identifica al responsable y sus datos de contacto; confirma finalidad, base jurídica, conservación de consultas, proveedores de alojamiento y correo, destinatarios y posibles transferencias internacionales. Define cómo se ejercen los derechos y se presenta una reclamación, y añade los datos del delegado de protección si procede. Referencia: [artículo 13 del RGPD](https://www.boe.es/doue/2016/119/L00001-00088.pdf).
- **Formulario:** revisa la información de privacidad junto a los campos con esos datos y valida el envío real antes de lanzar.
