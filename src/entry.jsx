const devServerAuthMode = import.meta.env.DEV
  && new URLSearchParams(window.location.search).get('authMode') === '1';

const localIntegrationPreview = import.meta.env.DEV
  && import.meta.env.VITE_LOCAL_INTEGRATION_PREVIEW === 'true';

if (import.meta.env.DEV && !devServerAuthMode && !localIntegrationPreview) {
  await import('./main.jsx');
} else {
  await import('./productionLogin.jsx');
}
