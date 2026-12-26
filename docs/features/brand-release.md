# Publicación

Todavía no se ha publicado ninguna versión. Falta lo siguiente:

1. Crear el fork público en GitHub y comprobar que coincide con `repository` en `brand/brand.json`.
2. Crear la clave del actualizador con `pnpm tauri signer generate`, en un equipo de confianza. La pública va en `updaterPubkey`; la privada y su contraseña, en dos copias seguras fuera del repositorio. **Si se pierde, las aplicaciones instaladas no podrán actualizarse.**
3. Contratar la firma de código de Windows. Sin ella, Windows avisa de «editor desconocido».
4. Adaptar `release-windows.yml` para que aplique la marca con `--release` antes de compilar. Hoy compilaría Rebost sin marca.
5. Desactivar en GitHub los flujos `Linux stores` y `Flatpak`: publican los paquetes de Rebost.

## Etiquetas

Nuestras versiones se etiquetan `edu-v1.0.0`. El fork contiene también las etiquetas `v1.0.0`… de Rebost, y las direcciones de actualización apuntarían a la equivocada. La publicación debe quedar marcada como *latest*, porque la aplicación busca `releases/latest/download/latest.json`.
