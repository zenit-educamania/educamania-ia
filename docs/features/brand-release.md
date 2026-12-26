# Publicación

Todavía no se ha publicado ninguna versión para usuarios.

## Instalador de prueba

Es para nosotros: no está firmado y no se actualiza solo.

- **En GitHub:** pestaña *Actions* → *Educamania Windows* → *Run workflow*. Al terminar, el instalador está en el apartado *Artifacts* de esa ejecución, durante 30 días. Hace falta iniciar sesión en GitHub.
- **En tu ordenador:** `powershell -ExecutionPolicy Bypass -File brand/scripts/build-windows.ps1`. Queda en `brand/dist/`.

`smoke-windows.ps1` lo instala, comprueba que se abre y que lleva las librerías de Visual C++, y lo desinstala. Se niega a ejecutarse si ya hay una copia instalada.

El flujo `Release Windows` es el de Rebost: compila sin nuestra marca. No lo uses.

## Qué falta para publicar a usuarios

1. Crear la clave del actualizador con `pnpm tauri signer generate`, en un equipo de confianza. La pública va en `updaterPubkey`; la privada y su contraseña, en dos copias seguras fuera del repositorio. **Si se pierde, las aplicaciones instaladas no podrán actualizarse.**
2. Contratar la firma de código de Windows. Sin ella, Windows avisa de «editor desconocido».
3. Ampliar el flujo para que firme, genere `latest.json` y publique la versión.

## Etiquetas

Nuestras versiones se etiquetan `edu-v1.0.0`. El fork contiene también las etiquetas `v1.0.0`… de Rebost, y las direcciones de actualización apuntarían a la equivocada. La publicación debe quedar marcada como *latest*, porque la aplicación busca `releases/latest/download/latest.json`.
