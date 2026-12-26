# Marca

El código del repositorio conserva los nombres de Rebost. `brand/scripts/apply.mjs` escribe en `brand/out/` una copia con nuestra marca, y esa copia es la que se compila. El motivo está en la [decisión 0001](../decisions/0001-brand-at-build-time.md).

## Qué se cambia y dónde

| Quiero cambiar | Fichero |
|---|---|
| Nombre, empresa, identificador, repositorio, versión, colores | `brand/brand.json` |
| Textos propios (es, ca, en; los demás idiomas usan el inglés) | `brand/locales/` |
| Recetas del paquete «Docentes» | `brand/pack.json` y `brand/locales/` |
| Logo | Ver «Cambiar el logo» |

El `identifier` decide la carpeta de datos. **No lo cambies después de la primera entrega**: los usuarios dejarían de ver sus estantes y conversaciones.

## Cambiar el logo

El símbolo está en `brand/assets/logo.svg` y en `logo.png` (2048 px, fondo transparente). Es un redibujado a partir de una imagen; si aparece el original vectorial, sustituye el SVG y regenera:

```
pip install pillow resvg_py
python brand/scripts/make-assets.py
pnpm tauri icon brand/assets/icon-source.png -o carpeta-temporal
```

Copia de la carpeta temporal a `brand/assets/icons/` los ficheros que ya hay allí, con los mismos nombres. `256x256.png` es una copia de `128x128@2x.png`.

## Compilar en Windows

Requisitos: los de [development.md](../development.md), con CMake y Rust en el `PATH`.

```
powershell -ExecutionPolicy Bypass -File brand/scripts/build-windows.ps1
```

Aplica la marca, compila y deja el instalador en `brand/dist/`. Detalles en [Publicación](brand-release.md).

## Qué comprueba

- Cada regla debe encontrar su texto. Si Rebost lo mueve, el script se detiene y dice cuál.
- No puede quedar ningún «Rebost» visible en la aplicación ni en el instalador de Windows, salvo el crédito de «Acerca de». Los empaquetados de macOS y Linux no se han adaptado del todo.
- La licencia MIT de Rebost y los avisos de terceros van dentro del instalador.

No se tocan los nombres internos (`rebost-search/v4`, `writtenByRebost`) ni las descargas del motor CUDA, que siguen viniendo de Frontierz con su huella SHA-256 fijada.

## Probar

```
cd brand
pnpm install
pnpm test          # reglas de marca y sincronización
pnpm e2e:build     # compila la app de pruebas
pnpm e2e           # la abre y la recorre con Playwright
```

La app de pruebas usa el identificador terminado en `.e2e`. Sus datos se borran en cada ejecución; los de la app instalada no se tocan.

## Datos personales

Todo se guarda en el ordenador del usuario, en `%APPDATA%\<identifier>`. Con la búsqueda web activada, la consulta sale a internet. Consulta [privacy.md](../privacy.md). Pendiente de validación legal: el uso con datos de alumnado.
