// ESM loader: short-circuit .css imports so React components can be
// imported and server-side rendered in Node for UI acceptance tests.
// No new runtime dependencies; uses only Node's built-in loader API.
export async function load(url, context, defaultLoad) {
  if (url.endsWith('.css')) {
    return { format: 'module', shortCircuit: true, source: 'export default {};' };
  }
  return defaultLoad(url, context, defaultLoad);
}
