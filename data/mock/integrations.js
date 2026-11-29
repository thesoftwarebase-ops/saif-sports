// Integration settings (mock). Same shape as the Atlas singleton
// `integrationSettings/_id=integrations`. Mock saves live in memory only;
// the Atlas path encrypts every secret before writing.
export const integrationSettings = {
  mode: 'mock',
  payments: {},
  notifications: {},
  media: {},
  email: {},
  updatedAt: null,
  updatedBy: null,
}
