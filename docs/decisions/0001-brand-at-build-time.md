# 0001. La marca se aplica al compilar

Fecha: 2026-12-26. Estado: aceptada.

## Contexto

Rebost publica versiones muy a menudo y su nombre aparece en cientos de líneas, entre ellas 15 catálogos de idioma. Queremos nuestra marca sin perder esas versiones.

## Opciones

- **Cambiar los ficheros directamente.** Es lo más simple hoy, pero cada versión nueva chocaría en los mismos ficheros.
- **Mantener una serie de parches.** Los parches dependen del contexto exacto y fallan con cambios cercanos.
- **Aplicar la marca al compilar, sobre una copia.** El código queda igual que el original.

## Decisión

La tercera. Todo lo nuestro vive en `brand/` y en ficheros nuevos de `docs/` y `.github/`.

## Consecuencias

- Las fusiones solo chocan donde cambiemos comportamiento de verdad.
- Hay que compilar desde `brand/out/`, no desde la raíz.
- Si Rebost mueve un texto, el script falla y hay que ajustar una regla.
- En la copia no se pasa la comprobación de formato: el nombre nuevo cambia el largo de las líneas.
- Las 5 pruebas de los paquetes AUR y Flathub no se ejecutan en la copia, porque no los publicamos.

## Pendiente de validación legal

- Disponibilidad del nombre en la OEPM y la EUIPO.
- Uso de la aplicación por docentes con datos personales de alumnado.
