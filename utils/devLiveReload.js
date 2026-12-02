const fs = require('fs');
const path = require('path');

function createDevLiveReload(dashboardDir) {
  const clients = new Set();

  const watcher = fs.watch(dashboardDir, { persistent: false }, (_event, changedFile) => {
    const filename = changedFile ? changedFile.toString() : '';
    if (filename && !/\.(?:html|css|js)$/i.test(filename)) return;

    const message = 'data: reload\n\n';
    clients.forEach((client) => {
      if (!client.writableEnded) client.write(message);
    });
  });

  return (req, res, next) => {
    if (req.path === '/__dev/events') {
      res.status(200);
      res.set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.flushHeaders();
      res.write(': live reload connected\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }

    if (req.method !== 'GET') return next();

    const requestedPage = req.path === '/' ? 'index.html' : path.basename(req.path);
    if (!['index.html', 'history.html', 'recap.html'].includes(requestedPage)) return next();

    const pagePath = path.join(dashboardDir, requestedPage);
    fs.readFile(pagePath, 'utf8', (error, html) => {
      if (error) return next();
      const liveReloadScript = `<script>
        (() => {
          const events = new EventSource('/dashboard/__dev/events');
          events.onmessage = (event) => {
            if (event.data === 'reload') window.location.reload();
          };
        })();
      </script>`;
      const output = html.replace(/<\/body>/i, `${liveReloadScript}</body>`);
      res.status(200).type('html').set('Cache-Control', 'no-store').send(output);
    });
  };
}

module.exports = { createDevLiveReload };
