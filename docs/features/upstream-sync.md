# Sincronización con Rebost

> El aviso semanal está desactivado desde el 2026-12-26. Se reactiva con `gh workflow enable brand-upstream-notice.yml`.

Cada lunes, un aviso automático abre una incidencia si Rebost ha publicado una versión que no tenemos. No fusiona nada. Solo funciona con el flujo `Upstream notice` en la rama principal y con Actions e Issues activados en el fork; GitHub suele traerlos desactivados.

## Traer una versión

```
git switch main
node brand/scripts/sync-upstream.mjs          # la última
node brand/scripts/sync-upstream.mjs v1.8.0   # una concreta
```

El script crea `sync/vX.Y.Z`, fusiona la etiqueta, aplica la marca y pasa las pruebas. No publica nada.

- **Hay conflictos:** se detiene y lista los ficheros. Resuélvelos y confirma. Git recuerda la solución para la próxima vez (`rerere`).
- **Una regla no encuentra su texto:** Rebost lo ha movido. Corrige la regla en `brand/scripts/apply.mjs`.
- **Aparece un «Rebost» visible nuevo:** añade una regla o, si es un dato interno, una excepción en `KEPT`.

Después ejecuta `pnpm e2e:build` y `pnpm e2e` en `brand/`, sube la versión en `brand.json` (el script rechaza las líneas con novedades de Rebost, como 1.4, 1.5 o 1.7) y anótala en `docs/CHANGELOG.md`.

Integra la rama con un **commit de fusión, nunca con squash**: el squash pierde la historia común y la siguiente sincronización repetiría todos los conflictos.

## Frecuencia

Una vez al mes, o en cuanto salga una corrección de seguridad.

## Preparar un clon nuevo

```
git remote add upstream https://github.com/Frontierz-AI/Rebost.git
git remote set-url --push upstream DISABLED_no_push_to_upstream
git config rerere.enabled true
```
