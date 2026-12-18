# Исходник 3D-сцены

`scene.js` — исходный код 3D-сцены главной страницы (Three.js).
Сайт подключает собранный файл `assets/js/scene.js`: в нём уже есть Three.js,
поэтому страница не обращается к внешним CDN.

Пересобрать после правок:

```sh
npm i --no-save three@0.187.0 esbuild
npx esbuild assets/js/src/scene.js --bundle --minify --format=iife --target=es2020 \
  --legal-comments=none --outfile=assets/js/scene.js
```

Three.js распространяется по лицензии MIT, текст — в `assets/js/three-LICENSE.md`.
