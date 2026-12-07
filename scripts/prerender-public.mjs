import { createServer as createViteServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const publicRoutes = ['/', '/search.html', '/services.html', '/about.html'];
const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'custom' });

try {
  const { App, FloatingWhatsApp } = await vite.ssrLoadModule('/src/main.jsx');

  for (const route of publicRoutes) {
    const url = new URL(route, 'https://realtyadvisorproperties.com');
    globalThis.location = url;
    globalThis.window = { location: url };

    const markup = renderToString(
      React.createElement(React.StrictMode, null,
        React.createElement(App),
        React.createElement(FloatingWhatsApp)
      )
    );
    const outputFile = resolve('dist', route === '/' ? 'index.html' : route.slice(1));
    const html = await readFile(outputFile, 'utf8');
    if (!html.includes('<div id="root"></div>')) {
      throw new Error(`Could not find the React root in ${outputFile}`);
    }
    await writeFile(outputFile, html.replace('<div id="root"></div>', `<div id="root">${markup}</div>`));
  }
} finally {
  delete globalThis.window;
  delete globalThis.location;
  await vite.close();
}
