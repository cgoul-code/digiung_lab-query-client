// VITE_API_BASE_URL overrides the default (used by tests/e2e and for pointing a
// build at another API). Without it the behaviour is unchanged.
export const webserverEndPoint = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV
  ? 'http://localhost:80'
  : 'https://lab-document-query-g6djhxfnajdjgmbr.swedencentral-01.azurewebsites.net');
