/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "6a53ae993378c632395db9952fbd250b"
  }, {
    "url": "pwa-512x512.png",
    "revision": "758081193928bc836cf8ae92367712a7"
  }, {
    "url": "pwa-192x192.png",
    "revision": "1967b838121b2b8faa159e88e9e49353"
  }, {
    "url": "index.html",
    "revision": "185e0434563f0ee67ad902fb900399d6"
  }, {
    "url": "icon.svg",
    "revision": "89369528b70c9dd1f574484d076d0ec0"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "7954d9ecb426c5bffd10bd8133b5e3e0"
  }, {
    "url": "vendor/pdfjs/pdf.worker.min.js",
    "revision": "a53a71a2a5d618ed0f86ebf099db032a"
  }, {
    "url": "vendor/pdfjs/pdf.min.js",
    "revision": "96de323330f8b8336f637a0051835e00"
  }, {
    "url": "assets/web-CHXcjbkc.js",
    "revision": null
  }, {
    "url": "assets/web-B6yOCgt5.js",
    "revision": null
  }, {
    "url": "assets/index-DTDN0Ljr.js",
    "revision": null
  }, {
    "url": "assets/index-C4ugqTJV.css",
    "revision": null
  }, {
    "url": "assets/aistudio/viewer_fc48ea4e.js",
    "revision": null
  }, {
    "url": "assets/aistudio/theme_97c03f1f.css",
    "revision": null
  }, {
    "url": "assets/aistudio/pdf.worker.min_feabdf30.js",
    "revision": null
  }, {
    "url": "assets/aistudio/pdf.min_5b5799e6.js",
    "revision": null
  }, {
    "url": "assets/aistudio/icons_a449ed53.css",
    "revision": null
  }, {
    "url": "assets/aistudio/app_bbf750f4.html",
    "revision": null
  }, {
    "url": "assets/aistudio/app_0442a640.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "7954d9ecb426c5bffd10bd8133b5e3e0"
  }, {
    "url": "icon.svg",
    "revision": "89369528b70c9dd1f574484d076d0ec0"
  }, {
    "url": "pwa-192x192.png",
    "revision": "1967b838121b2b8faa159e88e9e49353"
  }, {
    "url": "pwa-512x512.png",
    "revision": "758081193928bc836cf8ae92367712a7"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "6a53ae993378c632395db9952fbd250b"
  }, {
    "url": "manifest.webmanifest",
    "revision": "da72389f04814a187f9c0bf6ca6c322a"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
