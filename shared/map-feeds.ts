/** Regional observations requested on demand. Geometry is preserved for roads and warnings. */
export const mapFeedIds = ['jetee','rsqa-indice-qualite-air','swob','hydrometrie','aqhi','aqhi-previsions',
  'travaux-routiers','condition-routiere-hivernale-du-reseau-routier-mtq','avis-alertes','alertes-cap','seismes'] as const;
export type MapFeedId = typeof mapFeedIds[number];
