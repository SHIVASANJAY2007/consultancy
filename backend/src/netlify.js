const serverless = require('serverless-http');
const app = require('./app');

const rawHandler = serverless(app, {
  binary: ['application/pdf', 'application/octet-stream'],
});

function normalizeEventPath(event) {
  const path = event?.path || event?.rawPath || '/';
  if (path.startsWith('/.netlify/functions/api')) {
    const rest = path.slice('/.netlify/functions/api'.length);
    const normalized = `/api${rest.startsWith('/') || rest === '' ? rest : `/${rest}`}`;
    return {
      ...event,
      path: normalized,
      ...(event.rawPath ? { rawPath: normalized } : {}),
    };
  }
  return event;
}

exports.handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  return rawHandler(normalizeEventPath(event), context);
};
