export const SITE = {
  url: 'https://hemislop.de',
  name: 'HemiSlop',
  // Uhrzeit, zu der Releases freigeschaltet werden (Europe/Berlin). Laut Release-Plan gehen Videos um 18:00 raus.
  // Ausnahmen pro Titel: releaseTime in src/content/overlay.yaml.
  releaseTime: '18:00',
  socials: {
    youtube: 'https://www.youtube.com/@HemiSlop',
    instagram: 'https://www.instagram.com/hemislop',
    tiktok: 'https://www.tiktok.com/@hemislop',
    x: 'https://x.com/hemislop',
    // Künstlerprofil-URL eintragen, sobald es das Spotify-Profil gibt. null = Icon wird nicht angezeigt.
    spotify: null as string | null,
  },
  coreslopperNpm: 'https://www.npmjs.com/package/coreslopper',
};
